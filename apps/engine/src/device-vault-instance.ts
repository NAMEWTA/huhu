import { createHash } from "node:crypto";
import { statSync } from "node:fs";

/** Device decisions belong to this physical directory even when its copy keeps the Vault ID. */
export function deviceVaultInstance(root: string, vaultId: string): string | undefined {
  const stat = statSync(root, { bigint: true });
  if (stat.ino === 0n || stat.birthtimeNs <= 0n) return;
  const identity = [vaultId, stat.dev.toString(), stat.ino.toString(), stat.birthtimeNs.toString()];
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}
