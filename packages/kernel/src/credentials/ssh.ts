import { lstatSync } from "node:fs";
import path from "node:path";
import { isUtf8 } from "node:buffer";
import { createHash, createHmac } from "node:crypto";
import { errors, sshCredentialPolicy } from "@huhu/contracts";
import { z } from "zod";
import { CredentialError, credentialCipher, isCredentialEnvelope } from "./protection.js";
import { readJson } from "./versions.js";

export const sshCredentialPaths = [
  ".huhu/ssh/hosts/index.json",
  ".huhu/ssh/credentials/key.json",
  ".huhu/ssh/credentials/unlock.json",
] as const;

const { AuthKind, Purpose, purposes, OutboundProxyPolicy } = sshCredentialPolicy;
const SshHostProfile = z.object({
  name: z.string(),
  host: z.string(),
  port: z.int().min(1).max(65535).default(22),
  user: z.string(),
  jumpHostIds: z.array(z.string()).max(1).default([]),
  routeDisabled: z.literal(true).optional(),
  viaShell: z.literal(true).optional(),
  outboundProxy: OutboundProxyPolicy.optional(),
  tags: z.array(z.string()).default([]),
  connectTimeoutSec: z.number().min(1).max(300).optional(),
  keepaliveIntervalSec: z.int().min(0).max(3600).optional(),
  keepaliveCountMax: z.int().min(0).max(1000).optional(),
});
const OwnedHostId = z.string().regex(/^host-owned-[a-f0-9]{32}$/);
const HostDefinition = z.strictObject({
  ...SshHostProfile.shape,
  format: z.literal(1),
  configId: z.uuidv4(),
  authKind: AuthKind,
  keyId: z.uuidv4().optional(),
});
type HostDefinition = z.infer<typeof HostDefinition>;
const binding = z.strictObject({ purpose: Purpose, id: z.uuidv4(), ciphertext: z.base64().nullable() });
const entry = z.strictObject({
  entityId: OwnedHostId,
  revision: z.uuidv4(),
  definition: HostDefinition,
  bindings: z.array(binding),
});
const document = z.strictObject({ format: z.literal(1), keyId: z.uuidv4().nullable(), entries: z.array(entry) });
type Entry = z.infer<typeof entry>;
type Document = z.infer<typeof document>;

const header = z.strictObject({
  format: z.literal(1),
  id: z.uuidv4(),
  salt: z.base64().length(24),
  wrapped: z.base64(),
});
const envelope = header.extend({ checksum: z.hash("sha256") });
type Envelope = z.infer<typeof envelope>;
const unlockRecord = z.strictObject({
  format: z.literal(1),
  id: z.uuidv4(),
  key: z.base64().length(44),
  proof: z.hash("sha256"),
});

function corrupt(): never {
  throw new CredentialError("corrupt");
}

function target(host: HostDefinition) {
  return JSON.stringify([host.authKind, host.host.toLowerCase(), host.port, host.user]);
}

function aad(keyId: string, hostId: string, definition: HostDefinition, purpose: string, id: string) {
  return JSON.stringify(["huhu/ssh/credential/v1", keyId, hostId, target(definition), purpose, id]);
}

function applicable(definition: HostDefinition) {
  return definition.keyId ? [] : purposes[definition.authKind];
}

function parseHosts(bytes: Buffer) {
  const data = document.parse(readJson(bytes));
  const ids = new Set<string>();
  for (const row of data.entries) {
    if (ids.has(row.entityId) || new Set(row.bindings.map((item) => item.purpose)).size !== row.bindings.length)
      corrupt();
    ids.add(row.entityId);
    const names = applicable(row.definition);
    for (const ref of row.bindings) {
      if (!names.includes(ref.purpose) || (ref.ciphertext !== null && !data.keyId)) corrupt();
    }
  }
  return data;
}

function bindingBytes(encoded: string) {
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded) corrupt();
  return bytes;
}

function openBinding(row: Entry, ref: Entry["bindings"][number], id: string, key: Buffer) {
  if (!ref.ciphertext) corrupt();
  return credentialCipher.open(
    key,
    bindingBytes(ref.ciphertext),
    aad(id, row.entityId, row.definition, ref.purpose, ref.id),
  );
}

function validateKey(data: Document, key: Buffer, id: string) {
  if (data.keyId !== id) corrupt();
  for (const row of data.entries) {
    for (const ref of row.bindings) if (ref.ciphertext !== null) openBinding(row, ref, id, key);
  }
}

function checksum(value: z.infer<typeof header>) {
  return createHash("sha256")
    .update(JSON.stringify({ format: value.format, id: value.id, salt: value.salt, wrapped: value.wrapped }))
    .digest("hex");
}

function parseWrapping(bytes: Buffer) {
  const item = envelope.parse(readJson(bytes));
  const salt = Buffer.from(item.salt, "base64");
  const wrapped = Buffer.from(item.wrapped, "base64");
  // A 32-byte key encodes to 44 base64 characters inside a JSON string.
  if (
    item.checksum !== checksum(item) ||
    salt.length !== 16 ||
    salt.toString("base64") !== item.salt ||
    wrapped.toString("base64") !== item.wrapped ||
    !isCredentialEnvelope(wrapped, 46)
  )
    corrupt();
  return item;
}

// The copy can unlock itself. Bind its random data key to this exact envelope;
// never persist the user's passphrase or derive a key from a device or Vault ID.
function proof(item: Envelope, key: Buffer) {
  return createHmac("sha256", key)
    .update(JSON.stringify(["huhu/ssh/unlock/v1", item.id, item.checksum]))
    .digest("hex");
}

function parseUnlock(bytes: Buffer, item: Envelope) {
  if (bytes.length > 1024) corrupt();
  const record = unlockRecord.parse(readJson(bytes));
  if (record.id !== item.id) corrupt();
  const key = Buffer.from(record.key, "base64");
  if (key.length !== 32 || key.toString("base64") !== record.key || record.proof !== proof(item, key)) {
    key.fill(0);
    corrupt();
  }
  return key;
}

function checkedPath(files: { root: string; abs(file: string): string }, relative: string) {
  const segments = relative.split("/");
  let current = files.root;
  for (const [index, part] of segments.entries()) {
    current = path.join(current, part);
    const item = lstatSync(current, { throwIfNoEntry: false });
    if (
      item &&
      (item.isSymbolicLink() ||
        (index === segments.length - 1 ? !item.isFile() || item.nlink !== 1 : !item.isDirectory()))
    )
      corrupt();
  }
  return files.abs(relative);
}

export const sshCredentialStorage = {
  checkedPath,
  SshHostProfile,
  OwnedHostId,
  HostDefinition,
  document,
  target,
  applicable,
  aad,
  checksum,
  proof,
  parseHosts,
  parseWrapping,
  parseUnlock,
  openBinding,
  validateKey,
} as const;

export function validateSshCredentialGroup(data: ReadonlyMap<string, Buffer>): void {
  if (!data.size) return;
  try {
    const [index, wrapping, unlock] = sshCredentialPaths;
    for (const [file, bytes] of data) {
      if (!sshCredentialPaths.some((path) => path === file) || !isUtf8(bytes)) corrupt();
    }
    const hosts = data.get(index);
    if (!hosts) corrupt();
    const doc = parseHosts(hosts);
    const headerBytes = data.get(wrapping);
    const item = headerBytes && parseWrapping(headerBytes);
    if (doc.keyId !== (item?.id ?? null)) corrupt();
    const record = data.get(unlock);
    if (record) {
      if (!item) corrupt();
      const key = parseUnlock(record, item);
      try {
        validateKey(doc, key, item.id);
      } finally {
        key.fill(0);
      }
      return;
    }
    // A passphrase-only copy cannot authenticate the contents until SSH unlocks it.
    for (const row of doc.entries) {
      for (const { ciphertext } of row.bindings) {
        if (ciphertext !== null && !isCredentialEnvelope(bindingBytes(ciphertext))) corrupt();
      }
    }
  } catch {
    throw errors.invalidInput("SSH 主机与凭据文件不完整或损坏");
  }
}
