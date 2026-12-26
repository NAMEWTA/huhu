import { createHash } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { parseDefinitions } from "./module-credentials.js";
import { CredentialError } from "./protection.js";
import { dataKeyId, identityHash, readJson, snapshotSchema } from "./versions.js";

export function credentialKeyPath(id: string): string {
  return ".huhu/module-credential-keys/" + createHash("sha256").update(id).digest("hex") + ".key";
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
  let names: string[];
  if ("abs" in files) {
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
    for (const entry of entries) {
      if (!entry.configured.length) continue;
      const snapshot = read(base + "/snapshots/" + entry.revision + ".json");
      // A definition-only share deliberately has no bindings.
      if (!snapshot) continue;
      const parsed = snapshotSchema.safeParse(readJson(snapshot));
      if (!parsed.success || parsed.data.entityId !== entry.entityId || parsed.data.revision !== entry.revision)
        throw new CredentialError("corrupt");
      const purposes = new Set(entry.configured);
      for (const ref of parsed.data.references) {
        const folder = base + "/keys/" + ref.key;
        if (!purposes.delete(ref.purpose) || !read(folder + "/" + ref.version + ".bin"))
          throw new CredentialError("corrupt");
        const fingerprint = read(folder + "/fingerprint");
        const key = read(credentialKeyPath(dataKeyId(scope, ref.key)));
        if (
          !fingerprint ||
          (key && (key.length !== 32 || createHash("sha256").update(key).digest("hex") !== fingerprint.toString()))
        )
          throw new CredentialError("corrupt");
      }
    }
    read(base + "/initially-unbound.json");
  }
  return result;
}
