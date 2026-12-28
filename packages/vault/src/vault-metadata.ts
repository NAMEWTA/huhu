import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

export const VaultJsonSchema = z.object({
  kind: z.literal("huhu-vault"),
  id: z.string().regex(/^vault-[0-9a-z]+$/),
  name: z.string().min(1),
  description: z.string().default(""),
  formatVersion: z.number().int(),
  createdAt: z.string(),
});
export type VaultJson = z.infer<typeof VaultJsonSchema>;

export const FORMAT_VERSION = 1;

export const HUHU_DIR = ".huhu";

/** 本机标识：用于 runtime/<machineId>/ 目录名，同一台机器稳定。 */
export function machineId(): string {
  // A numeric container UID can own the Vault without an entry in /etc/passwd.
  const user = process.getuid?.() ?? os.userInfo().username;
  return createHash("sha256").update(`${os.hostname()}|${user}`).digest("hex").slice(0, 12);
}

/** 从目录向上查找含 .huhu/vault.json 的 Vault 根。 */
export function findVaultRoot(start: string): string | null {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, HUHU_DIR, "vault.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
