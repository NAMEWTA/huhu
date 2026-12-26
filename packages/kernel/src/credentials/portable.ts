import { createHash } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { parseDefinitions } from "./definitions.js";
import { CredentialError, open } from "./protection.js";
import { credentialContext, dataKeyId, identityHash, readJson, snapshotSchema, unboundSchema } from "./versions.js";

export function credentialKeyPath(id: string): string {
  return ".huhu/module-credential-keys/" + createHash("sha256").update(id).digest("hex") + ".key";
}

// A canonical one-line encoding avoids platform-dependent Git line ending conversion.
export function decodeCredentialKey(bytes: Buffer): Buffer {
  const key = Buffer.from(bytes.toString("utf8"), "base64");
  if (key.length === 32 && bytes.equals(Buffer.from(key.toString("base64")))) return key;
  key.fill(0);
  throw new CredentialError("corrupt");
}

export function isCredentialFile(file: string): boolean {
  return /^\.huhu\/module-credential(?:s|-keys|-values)(?:\/|$)/i.test(file);
}

/** Follow only committed definitions. New keys, staged revisions, pinned old readers and device receipts stay behind. */
export function credentialSnapshot(
  files: VaultFiles | ReadonlyMap<string, Buffer>,
  owners?: readonly string[],
): ReadonlyMap<string, Buffer> {
  const directory = ".huhu/module-credentials";
  const result = new Map<string, Buffer>();
  const selected = owners && new Set(owners.map((id) => identityHash(id)));
  const parents = new Set<string>();
  function checkParents(file: string) {
    if (!("abs" in files)) return;
    for (let i = file.indexOf("/"); i !== -1; i = file.indexOf("/", i + 1)) {
      const parent = file.slice(0, i);
      if (parents.has(parent)) continue;
      const info = lstatSync(files.abs(parent), { throwIfNoEntry: false });
      if (!info) return;
      if (!info.isDirectory()) throw new CredentialError("corrupt");
      parents.add(parent);
    }
  }
  let names: string[];
  if ("abs" in files) {
    checkParents(directory);
    const location = files.abs(directory);
    const stat = lstatSync(location, { throwIfNoEntry: false });
    if (!stat) return result;
    if (!stat.isDirectory()) throw new CredentialError("corrupt");
    names = readdirSync(location);
  } else {
    names = [...files.keys()]
      .filter((file) => file.startsWith(directory + "/"))
      .map((file) => file.slice(directory.length + 1));
  }

  function read(file: string): Buffer | undefined {
    const previous = result.get(file);
    if (previous) return previous;
    let value: Buffer | undefined;
    if ("abs" in files) {
      checkParents(file);
      const stat = lstatSync(files.abs(file), { throwIfNoEntry: false });
      if (!stat) return;
      if (!stat.isFile() || stat.nlink !== 1) throw new CredentialError("corrupt");
      value = files.read(file)?.bytes;
      if (!value) throw new CredentialError("conflict");
    } else {
      value = files.get(file);
    }
    if (value) result.set(file, value);
    return value;
  }

  for (const name of names) {
    if (!/^[0-9a-f]{64}\.json$/.test(name)) continue;
    const scope = name.slice(0, -5);
    if (selected && !selected.has(scope)) continue;
    const definition = directory + "/" + name;
    const base = ".huhu/module-credential-values/" + scope;
    const bytes = read(definition);
    if (!bytes) throw new CredentialError("conflict");
    const entries = parseDefinitions(bytes, z.json());
    const proof = read(base + "/initially-unbound.json");
    const unbound = proof ? unboundSchema.safeParse(readJson(proof)) : undefined;
    if (unbound && (!unbound.success || unbound.data.scope !== scope)) throw new CredentialError("corrupt");
    const initial = new Set(unbound?.data?.entries);
    for (const entry of entries) {
      if (!entry.configured.length) continue;
      const snapshot = read(base + "/snapshots/" + entry.revision + ".json");
      // A definition-only share deliberately has no bindings.
      if (!snapshot) {
        if (initial.has(identityHash(entry.entityId, entry.revision))) continue;
        if (!owners && "abs" in files && !lstatSync(files.abs(base), { throwIfNoEntry: false })) continue;
        throw new CredentialError("corrupt");
      }
      const parsed = snapshotSchema.safeParse(readJson(snapshot));
      if (!parsed.success || parsed.data.entityId !== entry.entityId || parsed.data.revision !== entry.revision)
        throw new CredentialError("corrupt");
      const purposes = new Set(entry.configured);
      for (const ref of parsed.data.references) {
        const folder = base + "/keys/" + ref.key;
        const envelope = read(folder + "/" + ref.version + ".bin");
        if (!purposes.delete(ref.purpose) || !envelope) throw new CredentialError("corrupt");
        const fingerprint = read(folder + "/fingerprint");
        const encoded = read(credentialKeyPath(dataKeyId(scope, ref.key)));
        if (!encoded) throw new CredentialError("missing-key");
        const key = decodeCredentialKey(encoded);
        try {
          if (!fingerprint || createHash("sha256").update(key).digest("hex") !== fingerprint.toString())
            throw new CredentialError("corrupt");
          open(key, envelope, credentialContext(scope, entry.entityId, ref));
        } finally {
          key.fill(0);
        }
      }
    }
  }
  return result;
}
