import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  closeSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { userInfo } from "node:os";
import path from "node:path";
import { z } from "zod";
import { errors, HuhuError } from "@huhu/contracts";
import { credentialCipher, type HuhuApi } from "@huhu/kernel";

type Files = HuhuApi["vault"]["files"];
const phrasePath = ".huhu/local/ssh/passphrase";
export const wrappingFile = ".huhu/ssh/credentials/key.json";
const settings = credentialCipher.defaults;
const header = z.strictObject({
  format: z.literal(1),
  id: z.uuidv4(),
  salt: z.base64().length(24),
  wrapped: z.base64(),
});
const envelope = header.extend({ checksum: z.hash("sha256") });
type Envelope = z.infer<typeof envelope>;
type Bootstrap = { item: Envelope; phrase: string };
export type KeyMaterial = { id: string; key: Buffer; bootstrap?: Bootstrap };
export type LockState = "new" | "locked" | "ready" | "corrupt";

function failure(reason: string, message: string) {
  return new HuhuError("SSH_AUTH_FAILED", message, { details: { reason } });
}

export function corrupt(): never {
  throw failure("vault-credentials-corrupt", "资料库的 SSH 凭据损坏或版本不匹配，请核对同步与备份。");
}

export function checkedPath(files: Files, relative: string) {
  const segments = relative.split("/");
  let current = files.root;
  for (const part of segments) {
    current = path.join(current, part);
    const item = lstatSync(current, { throwIfNoEntry: false });
    if (
      item &&
      (item.isSymbolicLink() || (part === segments.at(-1) ? !item.isFile() || item.nlink !== 1 : !item.isDirectory()))
    )
      corrupt();
  }
  return files.abs(relative);
}

function checksum(value: z.infer<typeof header>) {
  return createHash("sha256")
    .update(JSON.stringify({ format: value.format, id: value.id, salt: value.salt, wrapped: value.wrapped }))
    .digest("hex");
}

export function readWrapping(files: Files) {
  checkedPath(files, wrappingFile);
  const file = files.read(wrappingFile, "sha256");
  if (!file) return null;
  try {
    const value = envelope.parse(JSON.parse(file.bytes.toString("utf8")));
    if (value.checksum !== checksum(value)) corrupt();
    return { value, sha256: file.sha256 };
  } catch {
    return corrupt();
  }
}

function localFailure(): never {
  throw failure(
    "credential-storage-failed",
    "无法安全读写当前副本的 SSH 加密口令，请检查目录权限或仅本次输入登录密码。",
  );
}

function readLocal(files: Files) {
  try {
    const file = checkedPath(files, phrasePath);
    const entry = lstatSync(file, { throwIfNoEntry: false });
    if (!entry) return null;
    const fd = openSync(file, "r");
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1 || entry.dev !== stat.dev || entry.ino !== stat.ino || stat.size > 16384)
        localFailure();
      if (process.platform !== "win32" && (stat.uid !== process.getuid?.() || (stat.mode & 0o777) !== 0o600))
        localFailure();
      return readFileSync(fd, "utf8");
    } finally {
      closeSync(fd);
    }
  } catch {
    return localFailure();
  }
}

// Never stage this file through the operation log, history, or the package writer.
function saveLocal(files: Files, phrase: string) {
  files.assertWritable();
  const target = checkedPath(files, phrasePath);
  const temp = target + "." + randomUUID();
  try {
    mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    checkedPath(files, phrasePath);
    const fd = openSync(temp, "wx", 0o600);
    try {
      if (process.platform === "win32") {
        const icacls = path.join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "icacls.exe");
        execFileSync(icacls, [temp, "/inheritance:r", "/grant:r", userInfo().username + ":F"], {
          windowsHide: true,
          stdio: "ignore",
        });
      } else if ((fstatSync(fd).mode & 0o777) !== 0o600) localFailure();
      writeFileSync(fd, phrase, "utf8");
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    checkedPath(files, phrasePath);
    renameSync(temp, target);
  } catch {
    try {
      unlinkSync(temp);
    } catch {
      // An unpublished file is also confined to .huhu/local.
    }
    localFailure();
  }
}

const context = (id: string) => JSON.stringify(["huhu/ssh/key/v1", id]);

export class VaultKey {
  private cached?: { fingerprint: string; key: Buffer };
  private disposed = false;
  private loading?: Promise<void>;

  constructor(
    private readonly files: Files,
    private readonly validate: (key: Buffer, id: string) => void,
  ) {}

  dispose() {
    this.disposed = true;
    this.clear();
  }

  private clear() {
    this.cached?.key.fill(0);
    delete this.cached;
  }

  private remember(phrase: string, item: Envelope, key: Buffer) {
    if (this.disposed) throw errors.permissionDenied("资料库已关闭");
    this.clear();
    this.cached = { key: Buffer.from(key), fingerprint: this.fingerprint(phrase, item) };
  }

  private fingerprint(phrase: string, item: Envelope) {
    return createHash("sha256").update(item.checksum).update(phrase).digest("hex");
  }

  private async derive(phrase: string, item: Envelope) {
    const kek = await credentialCipher.derive(phrase, { ...settings, salt: item.salt });
    try {
      const key = Buffer.from(
        credentialCipher.open(kek, Buffer.from(item.wrapped, "base64"), context(item.id)),
        "base64",
      );
      if (key.length !== 32) corrupt();
      return key;
    } catch {
      throw failure("vault-phrase-invalid", "加密口令不正确，密文未更改。忘记口令后无法恢复原密码，请重新配置。");
    } finally {
      kek.fill(0);
    }
  }

  async status(expected: string | null): Promise<LockState> {
    try {
      const item = readWrapping(this.files)?.value;
      if (!item || (expected && item.id !== expected) || this.files.readOnly) {
        this.clear();
        if (!item) return expected ? "corrupt" : "new";
        return expected && item.id !== expected ? "corrupt" : "locked";
      }
      const phrase = readLocal(this.files);
      if (!phrase) {
        this.clear();
        return "locked";
      }
      if (this.cached?.fingerprint !== this.fingerprint(phrase, item)) {
        this.clear();
        if (!this.loading) {
          this.loading = this.derive(phrase, item)
            .then((key) => {
              try {
                if (readWrapping(this.files)?.value.checksum !== item.checksum || readLocal(this.files) !== phrase)
                  corrupt();
                this.remember(phrase, item, key);
              } finally {
                key.fill(0);
              }
            })
            .finally(() => {
              delete this.loading;
            });
        }
        await this.loading;
        if (this.cached?.fingerprint !== this.fingerprint(phrase, item)) return "locked";
      }
      return "ready";
    } catch (error) {
      this.clear();
      return error instanceof HuhuError && error.details?.reason === "vault-credentials-corrupt" ? "corrupt" : "locked";
    }
  }

  async unlock(phrase: string, expected: string | null, check: () => void) {
    this.files.assertWritable();
    const item = readWrapping(this.files)?.value;
    if (!item || (expected && item.id !== expected)) corrupt();
    const key = await this.derive(phrase, item);
    try {
      check();
      if (this.disposed || readWrapping(this.files)?.value.checksum !== item.checksum) corrupt();
      this.validate(key, item.id);
      saveLocal(this.files, phrase);
      this.remember(phrase, item, key);
    } finally {
      key.fill(0);
    }
  }

  // Reserve both portable paths until the first encrypted host and its key have
  // been published. Nothing writes a local secret before the final CAS check.
  async initialize(
    hostFile: string,
    material: KeyMaterial,
    check: () => void,
    publish: (write: Files["write"]) => Promise<unknown>,
  ) {
    const { item, phrase } = material.bootstrap!;
    await this.files.withCommit([hostFile, wrappingFile, phrasePath], async (write) => {
      check();
      if (this.disposed || readWrapping(this.files) || readLocal(this.files) !== null) corrupt();
      const { version } = await write(wrappingFile, Buffer.from(JSON.stringify(item)), {
        expectedVersion: null,
        beforeCommit: check,
      });
      let wroteLocal = false;
      try {
        saveLocal(this.files, phrase);
        wroteLocal = true;
        await publish(write);
      } catch (error) {
        if (this.files.currentVersion(wrappingFile) === version) {
          if (wroteLocal && readLocal(this.files) === phrase) unlinkSync(checkedPath(this.files, phrasePath));
          unlinkSync(checkedPath(this.files, wrappingFile));
        }
        throw error;
      }
      if (!this.disposed) this.remember(phrase, item, material.key);
    });
  }

  async acquire(expected: string | null, phrase?: string, check = () => {}): Promise<KeyMaterial> {
    this.files.assertWritable();
    const state = await this.status(expected);
    if (state === "corrupt") corrupt();
    if (state === "new") {
      if (readLocal(this.files) !== null) corrupt();
      if (!phrase) throw failure("vault-phrase-required", "首次保存主机凭据需要设置独立的 SSH 加密口令。");
      const id = randomUUID();
      const salt = randomBytes(16).toString("base64");
      const kek = await credentialCipher.derive(phrase, { ...settings, salt });
      const key = credentialCipher.newDataKey();
      try {
        const wrapped = credentialCipher.seal(kek, key.toString("base64"), context(id)).toString("base64");
        const fields = { format: 1, id, salt, wrapped } as const;
        const item = { ...fields, checksum: checksum(fields) };
        check();
        if (this.disposed || readWrapping(this.files)) corrupt();
        return { id, key: Buffer.from(key), bootstrap: { item, phrase } };
      } finally {
        key.fill(0);
        kek.fill(0);
      }
    } else if (state === "locked") {
      if (!phrase) throw failure("vault-phrase-locked", "请先输入当前资料库的 SSH 加密口令。");
      await this.unlock(phrase, expected, check);
    }
    check();
    const item = readWrapping(this.files)?.value;
    if (
      !item ||
      !this.cached ||
      (expected && item.id !== expected) ||
      this.cached.fingerprint !== this.fingerprint(readLocal(this.files) ?? "", item)
    )
      corrupt();
    return { id: item.id, key: Buffer.from(this.cached.key) };
  }
}
