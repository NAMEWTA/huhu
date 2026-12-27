import { randomUUID } from "node:crypto";
import { deviceVaultInstance } from "./device-vault-instance.js";
import { lstatSync, mkdirSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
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

type DeviceState = Required<Pick<CredentialOwner<unknown>, "localRoot" | "localVaultInstanceId">>;
export type ModuleCredentialHost = Pick<CredentialOwner<unknown>, "protection"> &
  (DeviceState | { localRoot?: never; localVaultInstanceId?: never });

/** Keep device state (approvals, proxies and job receipts) separate from portable keys. */
export function createModuleCredentialHost(
  vault: Vault,
  userData: string | undefined,
  protection: LocalCredentialProtection = new VaultCredentialProtection(vault),
): ModuleCredentialHost {
  const device = userData && path.isAbsolute(userData) ? deviceState(vault, userData) : undefined;
  return device ? { protection, ...device } : { protection };
}

/** A dispatch key controls a live process. It is never a portable login. */
export function homecliDispatchRoots(vault: Vault, host: ModuleCredentialHost) {
  // The same physical Vault must find pending receipts when the device store changes.
  const base = vault.runtimeDir;
  // Without a stable directory identity there is no proof that an old run belongs to this copy.
  const instance = host.localVaultInstanceId ?? deviceVaultInstance(vault.root, vault.id) ?? randomUUID();
  const directory = (provider: string) => path.join(base, "homecli", provider + "-dispatch", instance);
  return { codex: directory("codex"), claude: directory("claude"), pi: directory("pi"), agy: directory("agy") };
}

function deviceState(vault: Vault, userData: string): DeviceState | undefined {
  try {
    const localRoot = path.join(realpathSync.native(userData), "module-credentials");
    const root = realpathSync.native(vault.root);
    const relative = path.relative(root, localRoot);
    if (relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`)))
      return undefined;
    const current = lstatSync(localRoot, { throwIfNoEntry: false });
    if (current ? !current.isDirectory() : vault.readOnly) return undefined;
    const localVaultInstanceId = deviceVaultInstance(root, vault.id);
    if (!localVaultInstanceId) return undefined;
    if (!current) mkdirSync(localRoot, { mode: 0o700, recursive: true });
    return { localRoot, localVaultInstanceId };
  } catch {
    return undefined;
  }
}
