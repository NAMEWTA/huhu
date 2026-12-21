import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { saveStartupVault, startupVault } from "../src/main/startup-vault.js";

const profile = () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-startup-"));
  roots.push(root);
  return root;
};
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function vaultAt(root: string, id: string) {
  mkdirSync(path.join(root, ".huhu"), { recursive: true });
  writeFileSync(
    path.join(root, ".huhu/vault.json"),
    JSON.stringify({
      kind: "huhu-vault",
      id,
      name: "湖畔",
      description: "",
      formatVersion: 1,
      createdAt: new Date().toISOString(),
    }),
  );
}

test("只恢复同一资料库的最后一次选择，保留只读，显式路径优先，关闭可清除", async () => {
  const home = profile();
  const folder = profile();
  expect(await startupVault(home, undefined)).toBeNull();
  vaultAt(folder, "vault-lake");
  const choice = { path: folder, vaultId: "vault-lake", readOnly: true };
  await saveStartupVault(home, { ...choice, path: home });
  await saveStartupVault(home, choice);
  expect(JSON.parse(readFileSync(path.join(home, "last-vault.json"), "utf8"))).toEqual(choice);
  expect(await startupVault(home, undefined)).toEqual({ path: folder, readOnly: true, create: false });
  expect(await startupVault(home, home)).toEqual({ path: home, readOnly: false, create: true });
  expect(await startupVault(home, path.join(folder, "missing"))).toHaveProperty("error");
  await saveStartupVault(home, null);
  expect(await startupVault(home, undefined)).toBeNull();
});

test("目录离线、路径复用或记录损坏均要求改选，不新建目录", async () => {
  const home = profile();
  const folder = path.join(home, "gone");
  await saveStartupVault(home, { path: folder, vaultId: "vault-old", readOnly: false });
  expect(await startupVault(home, undefined)).toHaveProperty("error");
  mkdirSync(folder);
  expect(await startupVault(home, undefined)).toHaveProperty("error");
  vaultAt(folder, "vault-different");
  expect(await startupVault(home, undefined)).toHaveProperty("error");
  writeFileSync(path.join(home, "last-vault.json"), "{");
  expect(await startupVault(home, undefined)).toHaveProperty("error");
});
