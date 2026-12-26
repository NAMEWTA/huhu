import { createHash, randomBytes, randomUUID } from "node:crypto";
import { closeSync, fstatSync, lstatSync, openSync, readFileSync, unlinkSync } from "node:fs";
import { HuhuError } from "@huhu/contracts";
import {
  CredentialError,
  credentialCipher,
  sshCredentialPaths,
  sshCredentialStorage,
  type HuhuApi,
} from "@huhu/kernel";

type Files = HuhuApi["vault"]["files"];
export const [, wrappingFile, unlockFile] = sshCredentialPaths;
const settings = credentialCipher.defaults;
const { parseWrapping, parseUnlock, checksum, proof } = sshCredentialStorage;
type Envelope = ReturnType<typeof parseWrapping>;
export type KeyMaterial = { id: string; checksum: string; key: Buffer; bootstrap?: Envelope };
export type LockState = "new" | "locked" | "ready" | "corrupt";

function failure(reason: string, message: string) {
  return new HuhuError("SSH_AUTH_FAILED", message, { details: { reason } });
}

export function corrupt(): never {
  throw failure("vault-credentials-corrupt", "资料库的 SSH 凭据损坏或版本不匹配，请核对同步与备份。");
}

export function checkedPath(files: Files, relative: string) {
  try {
    return sshCredentialStorage.checkedPath(files, relative);
  } catch {
    return corrupt();
  }
}

export function readWrapping(files: Files) {
  checkedPath(files, wrappingFile);
  const file = files.read(wrappingFile, "sha256");
  if (!file) return null;
  try {
    return { value: parseWrapping(file.bytes), sha256: file.sha256 };
  } catch {
    return corrupt();
  }
}

export function readUnlock(files: Files, item: Envelope | undefined) {
  const file = checkedPath(files, unlockFile);
  const entry = lstatSync(file, { throwIfNoEntry: false });
  if (!entry) return null;
  if (!item) corrupt();
  const fd = openSync(file, "r");
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || entry.dev !== stat.dev || entry.ino !== stat.ino || stat.size > 1024)
      corrupt();
    const bytes = readFileSync(fd);
    try {
      const key = parseUnlock(bytes, item);
      return { key, sha256: createHash("sha256").update(bytes).digest("hex") };
    } catch {
      return corrupt();
    } finally {
      bytes.fill(0);
    }
  } finally {
    closeSync(fd);
  }
}

const context = (id: string) => JSON.stringify(["huhu/ssh/key/v1", id]);

export class VaultKey {
  private disposed = false;

  constructor(
    private readonly files: Files,
    private readonly validate: (key: Buffer, id: string) => void,
  ) {}

  dispose() {
    this.disposed = true;
  }

  private async derive(phrase: string, item: Envelope) {
    const kek = await credentialCipher.derive(phrase, { ...settings, salt: item.salt });
    try {
      const key = Buffer.from(
        credentialCipher.open(kek, Buffer.from(item.wrapped, "base64"), context(item.id)),
        "base64",
      );
      if (key.length !== 32) {
        key.fill(0);
        corrupt();
      }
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
      if (expected !== (item?.id ?? null)) return "corrupt";
      if (this.files.readOnly || this.disposed) return item ? "locked" : "new";
      const record = readUnlock(this.files, item);
      if (!record) return item ? "locked" : "new";
      record.key.fill(0);
      return "ready";
    } catch (error) {
      return error instanceof HuhuError && error.details?.reason === "vault-credentials-corrupt" ? "corrupt" : "locked";
    }
  }

  assertCurrent(material: KeyMaterial) {
    const item = readWrapping(this.files)?.value;
    if (this.disposed || item?.id !== material.id || item.checksum !== material.checksum) corrupt();
    const record = readUnlock(this.files, item);
    if (!record) corrupt();
    try {
      if (!record.key.equals(material.key)) corrupt();
    } finally {
      record.key.fill(0);
    }
  }

  private async saveUnlock(write: Files["write"], item: Envelope, key: Buffer, check: () => void) {
    const bytes = Buffer.from(
      JSON.stringify({ format: 1, id: item.id, key: key.toString("base64"), proof: proof(item, key) }),
    );
    try {
      return await write(unlockFile, bytes, {
        expectedVersion: null,
        beforeCommit: () => {
          check();
          checkedPath(this.files, unlockFile);
          if (this.disposed || readWrapping(this.files)?.value.checksum !== item.checksum) corrupt();
        },
      });
    } finally {
      bytes.fill(0);
    }
  }

  async unlock(phrase: string, expected: string | null, check: () => void) {
    this.files.assertWritable();
    const item = readWrapping(this.files)?.value;
    if (!item || item.id !== expected) corrupt();
    const key = await this.derive(phrase, item);
    try {
      await this.files.withCommit([wrappingFile, unlockFile], async (write) => {
        check();
        if (this.disposed || readWrapping(this.files)?.value.checksum !== item.checksum) corrupt();
        this.validate(key, item.id);
        const existing = readUnlock(this.files, item);
        if (existing) {
          try {
            if (!existing.key.equals(key)) corrupt();
          } finally {
            existing.key.fill(0);
          }
          return;
        }
        await this.saveUnlock(write, item, key, check);
      });
    } catch (error) {
      if (error instanceof HuhuError || error instanceof CredentialError) throw error;
      throw new CredentialError("storage-failed");
    } finally {
      key.fill(0);
    }
  }

  // Reserve all three paths until the first encrypted host is published.
  async initialize(
    hostFile: string,
    material: KeyMaterial,
    check: () => void,
    publish: (write: Files["write"]) => Promise<unknown>,
  ) {
    const item = material.bootstrap!;
    await this.files.withCommit([hostFile, wrappingFile, unlockFile], async (write) => {
      check();
      if (this.disposed || readWrapping(this.files) || this.files.exists(unlockFile)) corrupt();
      const { version } = await write(wrappingFile, Buffer.from(JSON.stringify(item)), {
        expectedVersion: null,
        beforeCommit: check,
      });
      let unlockVersion: string | undefined;
      try {
        unlockVersion = (await this.saveUnlock(write, item, material.key, check)).version;
        await publish(write);
      } catch (error) {
        if (this.files.currentVersion(wrappingFile) === version) {
          if (unlockVersion && this.files.currentVersion(unlockFile) === unlockVersion)
            unlinkSync(checkedPath(this.files, unlockFile));
          unlinkSync(checkedPath(this.files, wrappingFile));
        }
        throw error;
      }
    });
  }

  async acquire(expected: string | null, phrase?: string, check = () => {}): Promise<KeyMaterial> {
    this.files.assertWritable();
    const state = await this.status(expected);
    if (state === "corrupt") corrupt();
    if (state === "new") {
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
        return { id, checksum: item.checksum, key: Buffer.from(key), bootstrap: item };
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
    if (this.disposed || !item || item.id !== expected) corrupt();
    const record = readUnlock(this.files, item);
    if (!record) corrupt();
    return { id: item.id, checksum: item.checksum, key: record.key };
  }
}
