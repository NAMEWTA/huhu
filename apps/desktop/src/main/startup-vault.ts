import { HUHU_DIR, VaultJsonSchema } from "@huhu/vault";
import { randomUUID } from "node:crypto";
import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

interface Selection {
  path: string;
  vaultId: string;
  readOnly: boolean;
}

type Startup = { path: string; readOnly: boolean; create: boolean } | { error: string } | null;

const recordPath = (profile: string) => path.join(profile, "last-vault.json");

/** Only an explicit launch may initialize a folder. A remembered path may now point at a different vault. */
export async function startupVault(profile: string, explicit: string | undefined): Promise<Startup> {
  if (explicit) {
    try {
      if ((await stat(explicit)).isDirectory()) return { path: explicit, create: true, readOnly: false };
    } catch {
      // Do not fall through to an unrelated personal vault.
    }
    return { error: "指定的资料库目录不可用，请重新选择。" };
  }

  let raw: string;
  try {
    raw = await readFile(recordPath(profile), "utf8");
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "ENOENT") return null;
    return { error: "无法读取上次的资料库记录，请重新选择。" };
  }
  try {
    const saved: Partial<Selection> = JSON.parse(raw);
    if (
      typeof saved.path === "string" &&
      path.isAbsolute(saved.path) &&
      typeof saved.readOnly === "boolean" &&
      typeof saved.vaultId === "string"
    ) {
      const metadata = await readFile(path.join(saved.path, HUHU_DIR, "vault.json"), "utf8");
      const vault = VaultJsonSchema.parse(JSON.parse(metadata));
      if (vault.id === saved.vaultId) return { path: saved.path, create: false, readOnly: saved.readOnly };
    }
  } catch {
    // Missing media, invalid JSON and access errors all require an explicit choice.
  }
  return { error: "上次的资料库不可用或已更换，请重新选择。" };
}

/** A failed preference update must never turn a successful engine start into a failed open. */
export async function saveStartupVault(profile: string, selection: Selection | null): Promise<void> {
  const file = recordPath(profile);
  const temp = file + "." + randomUUID();
  try {
    if (!selection) {
      await rm(file, { force: true });
      return;
    }
    await writeFile(temp, JSON.stringify(selection), { flag: "wx", mode: 0o600 });
    await rename(temp, file);
  } catch {
    await rm(temp, { force: true }).catch(() => undefined);
    console.warn("无法更新资料库启动记录。");
  }
}
