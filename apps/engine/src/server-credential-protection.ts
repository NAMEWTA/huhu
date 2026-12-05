import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readSync, realpathSync, unlinkSync, type BigIntStats } from "node:fs";
import { open } from "node:fs/promises";
import path from "node:path";
import { LocalProtectionError, type LocalCredentialProtection } from "@huhu/kernel";
import { z } from "zod";

const NAMESPACE = "HUHU.Workbench.ModuleCredentials.v1";
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const MAX_ENVELOPE_BYTES = 1024;
const wrappedKeySchema = z.strictObject({
  format: z.literal(1),
  nonce: z.base64url().length(16),
  tag: z.base64url().length(22),
  ciphertext: z.base64url().length(43),
});
type WrappedKey = z.infer<typeof wrappedKeySchema>;

function unavailable(): LocalProtectionError {
  return new LocalProtectionError("unavailable");
}

function codeOf(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}

function readPrivateFile(file: string, uid: bigint, limit: number): { bytes: Buffer; stat: BigIntStats } | null {
  let fd: number;
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    if (codeOf(error) === "ENOENT") return null;
    throw error;
  }
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.uid !== uid || (stat.mode & 0o7777n & ~0o600n) !== 0n || stat.size > BigInt(limit)) throw unavailable();
    const size = Number(stat.size);
    const bytes = Buffer.alloc(size + 1);
    try {
      if (readSync(fd, bytes, 0, bytes.length, 0) !== size) throw unavailable();
      return { bytes: bytes.subarray(0, size), stat };
    } catch (error) {
      bytes.fill(0);
      throw error;
    }
  } finally {
    closeSync(fd);
  }
}

function wrap(key: Buffer, wrappingKey: Buffer, context: Buffer): WrappedKey {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv("aes-256-gcm", wrappingKey, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(context);
  const ciphertext = Buffer.concat([cipher.update(key), cipher.final()]);
  return { format: 1, nonce: nonce.toString("base64url"), tag: cipher.getAuthTag().toString("base64url"), ciphertext: ciphertext.toString("base64url") };
}

function unwrap(bytes: Buffer, wrappingKey: Buffer, context: Buffer): Buffer {
  const value = wrappedKeySchema.parse(JSON.parse(bytes.toString("utf8")));
  const decipher = createDecipheriv("aes-256-gcm", wrappingKey, Buffer.from(value.nonce, "base64url"), { authTagLength: TAG_BYTES });
  decipher.setAAD(context);
  decipher.setAuthTag(Buffer.from(value.tag, "base64url"));
  const key = decipher.update(Buffer.from(value.ciphertext, "base64url"));
  try {
    decipher.final();
    return key;
  } catch (error) {
    key.fill(0);
    throw error;
  }
}

/** The host supplies its state root and an existing root key file. */
export class ServerCredentialProtection implements LocalCredentialProtection {
  private readonly stateRoot: string;
  private readonly uid: bigint;

  constructor(
    stateRoot: string,
    private readonly rootKeyFile: string,
  ) {
    const uid = process.getuid?.();
    if (uid === undefined || !path.isAbsolute(stateRoot) || !path.isAbsolute(rootKeyFile)) throw unavailable();
    try {
      this.stateRoot = realpathSync.native(stateRoot);
      this.uid = BigInt(uid);
    } catch {
      throw unavailable();
    }
  }

  async read(keyId: string): Promise<Buffer | null> {
    return this.withWrappingKey(keyId, (entryId, wrappingKey, context) => {
      const directory = this.protectedDirectory(false);
      if (!directory) return null;
      const entry = readPrivateFile(this.entryPath(directory, entryId), this.uid, MAX_ENVELOPE_BYTES);
      return entry ? unwrap(entry.bytes, wrappingKey, context) : null;
    });
  }

  async create(keyId: string, key: Buffer): Promise<void> {
    if (key.length !== KEY_BYTES) throw unavailable();
    try {
      const { directory, target, bytes } = this.withWrappingKey(keyId, (entryId, wrappingKey, context) => {
        const directory = this.protectedDirectory(true);
        const envelope = wrap(key, wrappingKey, context);
        return { directory, target: this.entryPath(directory, entryId), bytes: Buffer.from(JSON.stringify(envelope) + "\n") };
      });
      const stage = path.join(directory, `.wrapped-key-${randomUUID()}.tmp`);
      const handle = await open(stage, "wx", 0o600);
      try {
        try {
          await handle.chmod(0o600);
          await handle.writeFile(bytes);
          await handle.sync();
        } finally {
          await handle.close();
        }
        this.withWrappingKey(keyId, (_, wrappingKey, context) => {
          if (this.protectedDirectory(false) !== directory) throw unavailable();
          // Recheck the root after asynchronous staging, before making the new entry visible.
          unwrap(bytes, wrappingKey, context).fill(0);
          linkSync(stage, target);
        });
      } finally {
        // Publication commits at link. A staging cleanup failure cannot undo a committed create.
        try {
          if (this.protectedDirectory(false) === directory) unlinkSync(stage);
        } catch {
          // The staging file contains only the wrapped key.
        }
      }
    } catch {
      throw unavailable();
    }
  }

  async remove(keyId: string): Promise<void> {
    this.withWrappingKey(keyId, (entryId, wrappingKey, context) => {
      const directory = this.protectedDirectory(false);
      if (!directory) return;
      const file = this.entryPath(directory, entryId);
      const entry = readPrivateFile(file, this.uid, MAX_ENVELOPE_BYTES);
      if (!entry) return;
      unwrap(entry.bytes, wrappingKey, context).fill(0);
      const current = lstatSync(file, { bigint: true, throwIfNoEntry: false });
      if (!current) return;
      if (current.dev !== entry.stat.dev || current.ino !== entry.stat.ino) throw unavailable();
      try {
        unlinkSync(file);
      } catch (error) {
        if (codeOf(error) !== "ENOENT") throw error;
      }
    });
  }

  private withWrappingKey<T>(keyId: string, use: (entryId: string, wrappingKey: Buffer, context: Buffer) => T): T {
    try {
      const root = readPrivateFile(this.rootKeyFile, this.uid, KEY_BYTES);
      if (!root) throw unavailable();
      try {
        if (root.bytes.length !== KEY_BYTES) throw unavailable();
        const entryId = createHash("sha256").update(keyId).digest("hex");
        const context = Buffer.from(JSON.stringify([NAMESPACE, entryId]));
        const wrappingKey = Buffer.from(hkdfSync("sha256", root.bytes, "", context, KEY_BYTES));
        try {
          return use(entryId, wrappingKey, context);
        } finally {
          wrappingKey.fill(0);
        }
      } finally {
        root.bytes.fill(0);
      }
    } catch {
      throw unavailable();
    }
  }

  private entryPath(directory: string, entryId: string): string {
    return path.join(directory, `${entryId}.json`);
  }

  private protectedDirectory(create: true): string;
  private protectedDirectory(create: false): string | null;
  private protectedDirectory(create: boolean): string | null {
    const root = lstatSync(this.stateRoot, { bigint: true });
    if (!root.isDirectory() || root.uid !== this.uid || (root.mode & 0o022n) !== 0n) throw unavailable();
    const modules = path.join(this.stateRoot, "module-credentials");
    const protectedKeys = path.join(modules, "protected");
    for (const directory of [modules, protectedKeys]) {
      if (create) {
        try {
          mkdirSync(directory, { mode: 0o700 });
        } catch (error) {
          if (codeOf(error) !== "EEXIST") throw error;
        }
      }
      const stat = lstatSync(directory, { bigint: true, throwIfNoEntry: false });
      if (!stat && !create) return null;
      if (!stat?.isDirectory() || stat.uid !== this.uid || (stat.mode & 0o077n) !== 0n) throw unavailable();
    }
    return protectedKeys;
  }
}
