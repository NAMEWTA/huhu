import { createCipheriv, createDecipheriv, randomBytes, scrypt } from "node:crypto";

const MAGIC = Buffer.from("HUHU-CRED\x00\x01", "binary");
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

export class LocalProtectionError extends Error {
  constructor(readonly reason: "locked" | "denied" | "unavailable") {
    super(reason);
  }
}

/** Key storage for the open Vault. Key IDs are chosen by the transaction owner. */
export interface LocalCredentialProtection {
  /** Return a caller-owned key buffer, or null only when the exact entry is absent. */
  read(keyId: string): Promise<Buffer | null>;
  /** Create a new entry. The caller retains ownership of the buffer. */
  create(keyId: string, key: Buffer): Promise<void>;
  /** Delete the exact entry. An already absent entry also counts as success. */
  remove(keyId: string): Promise<void>;
}

export type CredentialErrorCode =
  | "invalid-input"
  | "conflict"
  | "not-found"
  | "unconfigured"
  | "unbound"
  | "missing-key"
  | "locked"
  | "denied"
  | "unavailable"
  | "corrupt"
  | "storage-failed"
  | "operation-failed"
  | "cancelled";

export class CredentialError extends Error {
  constructor(readonly code: CredentialErrorCode) {
    super(code);
  }
}

export const newDataKey = (): Buffer => randomBytes(KEY_LENGTH);

function derive(password: string, kdf: { salt: string; N: number; r: number; p: number }): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(
      password.normalize("NFKC"),
      Buffer.from(kdf.salt, "base64"),
      KEY_LENGTH,
      { N: kdf.N, r: kdf.r, p: kdf.p, maxmem: 256 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}

export const credentialCipher = {
  newDataKey,
  seal,
  open,
  derive,
  defaults: { name: "scrypt", N: 2 ** 17, r: 8, p: 1 },
} as const;

// Same AES-256-GCM construction as Safe, with an independent envelope and AAD domain.
export function seal(key: Buffer, value: string, aad: string): Buffer {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_LENGTH });
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

// Keep binary envelopes binary on Git checkouts, even with core.autocrlf.
export function isCredentialEnvelope(envelope: Buffer, payloadBytes?: number): boolean {
  const header = MAGIC.length + IV_LENGTH + TAG_LENGTH;
  return (
    envelope.length >= header + 2 &&
    (payloadBytes === undefined || envelope.length === header + payloadBytes) &&
    envelope.subarray(0, MAGIC.length).equals(MAGIC)
  );
}

export function open(key: Buffer, envelope: Buffer, aad: string): string {
  const ivEnd = MAGIC.length + IV_LENGTH;
  const tagEnd = ivEnd + TAG_LENGTH;
  if (key.length !== KEY_LENGTH || !isCredentialEnvelope(envelope)) {
    throw new CredentialError("corrupt");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, envelope.subarray(MAGIC.length, ivEnd), {
      authTagLength: TAG_LENGTH,
    });
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(envelope.subarray(ivEnd, tagEnd));
    const bytes = decipher.update(envelope.subarray(tagEnd));
    try {
      decipher.final();
      const value: unknown = JSON.parse(bytes.toString("utf8"));
      if (typeof value !== "string") throw new CredentialError("corrupt");
      return value;
    } finally {
      bytes.fill(0);
    }
  } catch {
    throw new CredentialError("corrupt");
  }
}
