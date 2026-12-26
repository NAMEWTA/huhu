import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  credentialKeyPath,
  decodeCredentialKey,
  LocalProtectionError,
  type CredentialOwner,
  type LocalCredentialProtection,
} from "@huhu/kernel";
import type { Vault } from "@huhu/vault";

/** Keys travel with a full Vault copy. Only the writer may access them. */
class VaultCredentialProtection implements LocalCredentialProtection {
  constructor(private readonly vault: Vault) {}

  private entry(keyId: string, create = false) {
    this.vault.assertWritable();
    const folder = ".huhu/module-credential-keys";
    const directory = this.vault.files.abs(folder);
    const parent = lstatSync(path.dirname(directory));
    const current = lstatSync(directory, { throwIfNoEntry: false });
    if (!parent.isDirectory() || (current && !current.isDirectory())) throw new LocalProtectionError("unavailable");
    if (!current && create) mkdirSync(directory, { mode: 0o700 });
    const file = this.vault.files.abs(credentialKeyPath(keyId));
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new LocalProtectionError("unavailable");
    return { file, exists: !!stat };
  }

  async read(keyId: string): Promise<Buffer | null> {
    const { file, exists } = this.entry(keyId);
    return exists ? decodeCredentialKey(readFileSync(file)) : null;
  }

  async create(keyId: string, key: Buffer): Promise<void> {
    if (key.length !== 32) throw new LocalProtectionError("unavailable");
    const { file, exists } = this.entry(keyId, true);
    if (exists) throw new LocalProtectionError("unavailable");
    writeFileSync(file, key.toString("base64"), { flag: "wx", mode: 0o600, flush: true });
  }

  async remove(keyId: string): Promise<void> {
    const { file, exists } = this.entry(keyId);
    if (exists) unlinkSync(file);
  }
}

export type ModuleCredentialHost = Pick<CredentialOwner<unknown>, "localRoot" | "localVaultInstanceId" | "protection">;

/** Keep device state (approvals, proxies and job receipts) separate from portable keys. */
export function createModuleCredentialHost(
  vault: Vault,
  userData: string,
  protection: LocalCredentialProtection = new VaultCredentialProtection(vault),
): ModuleCredentialHost | undefined {
  try {
    if (!path.isAbsolute(userData)) return undefined;
    const localRoot = path.join(realpathSync.native(userData), "module-credentials");
    const root = realpathSync.native(vault.root);
    const relative = path.relative(root, localRoot);
    if (relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`)))
      return undefined;
    const current = lstatSync(localRoot, { throwIfNoEntry: false });
    if (current ? !current.isDirectory() : vault.readOnly) return undefined;
    const stat = statSync(root, { bigint: true });
    if (stat.ino === 0n || stat.birthtimeNs <= 0n) return undefined;
    if (!current) mkdirSync(localRoot, { mode: 0o700, recursive: true });
    // A copy of the portable ID in a new directory gets a distinct local binding.
    const identity = [vault.id, stat.dev.toString(), stat.ino.toString(), stat.birthtimeNs.toString()];
    const localVaultInstanceId = createHash("sha256").update(JSON.stringify(identity)).digest("hex");
    return { localRoot, localVaultInstanceId, protection };
  } catch {
    return undefined;
  }
}
