import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { DEFAULT_SYNC, SyncConfigPatch, SyncConfigSchema, VaultSync, classify } from "../src/engine/sync.js";
import {
  SyncConfigStore,
  DEFAULT_SYNC as configurationDefaults,
  SyncConfigPatch as configurationPatch,
  SyncConfigSchema as configurationSchema,
} from "../src/engine/sync-config-store.js";
import { classify as classifyPolicy, matchingExclude } from "../src/engine/sync-policy.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-sync-config-owner-"));
  dirs.push(root);
  const dir = path.join(root, ".huhu", "sync");
  mkdirSync(dir, { recursive: true });
  return { root, dir, file: path.join(dir, "config.json") };
}

test("配置和通常同步范围由独立所有者导出，保留原入口身份与原有默认白名单", () => {
  expect(DEFAULT_SYNC).toBe(configurationDefaults);
  expect(SyncConfigSchema).toBe(configurationSchema);
  expect(SyncConfigPatch).toBe(configurationPatch);
  expect(classify).toBe(classifyPolicy);
  expect(DEFAULT_SYNC.mode).toBe("off");
  for (const file of ["Readme.md", "资料/图片.png", ".huhu/notes/index.json"])
    expect(classifyPolicy(file, DEFAULT_SYNC.exclude)).toEqual({ include: true });
  for (const file of [
    ".huhu/ledger/books.json",
    ".huhu/mcp/sources.json",
    ".huhu/mcp-portable/sources.json",
    ".huhu/local/fixture",
    ".huhu/runtime/fixture",
    ".huhu/cache/fixture",
  ])
    expect(classifyPolicy(file, DEFAULT_SYNC.exclude)).toMatchObject({ include: false });
  const rules = ["cache/", "*.tmp", "/draft.md", "a/**/memo.md"];
  expect(matchingExclude("docs/cache/data.md", rules)).toBe("cache/");
  expect(matchingExclude("notes/draft.md", rules)).toBeUndefined();
  expect(classify("a/b/c/memo.md", rules)).toEqual({ include: false, reason: "匹配排除规则 a/**/memo.md" });
});

test("读取、计划覆盖和版本身份不写盘；正常计划设置更新不持久化调度器自己的字段", () => {
  const { root, dir, file } = fixture();
  writeFileSync(
    file,
    JSON.stringify({
      remote: "https://example.invalid/project",
      branch: "main",
      exclude: ["draft/"],
      pullIntervalSec: 2,
      pushIntervalSec: 9999,
      mode: "off",
      authReconfigurationRequired: true,
    }),
  );
  const before = readFileSync(file);
  const scheduler = () => ({ mode: "follow" as const, pullIntervalSec: 43, pushIntervalSec: 68 });
  const configStore = new SyncConfigStore(root, scheduler);
  const publicSync = new VaultSync(root, undefined, {}, undefined, false, undefined, scheduler);
  const stored = configStore.readStoredConfig();
  expect(stored.config.pullIntervalSec).toBe(DEFAULT_SYNC.pullIntervalSec);
  expect(stored.config.pushIntervalSec).toBe(DEFAULT_SYNC.pushIntervalSec);
  expect(configStore.readConfig().config).toEqual(publicSync.config());
  expect(configStore.toolConfig()).toEqual(publicSync.toolConfig());
  expect(publicSync.config()).toMatchObject({ mode: "follow", pullIntervalSec: 43, pushIntervalSec: 68 });
  expect(readFileSync(file)).toEqual(before);
  const oldRevision = publicSync.toolConfig().revision;
  publicSync.update({ branch: "notes" });
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
    remote: "https://example.invalid/project",
    branch: "notes",
    exclude: ["draft/"],
    authReconfigurationRequired: true,
  });
  expect(publicSync.toolConfig().revision).not.toBe(oldRevision);
  expect(publicSync.config()).toMatchObject({
    mode: "follow",
    branch: "notes",
    pullIntervalSec: 43,
    pushIntervalSec: 68,
  });
  expect(readdirSync(dir)).toEqual(["config.json"]);
  publicSync.dispose();
});

test("只读 Vault 保持拒绝，普通新目标清除旧配置迁移状态但保留原默认字段", () => {
  const { root, file } = fixture();
  writeFileSync(file, JSON.stringify({ remote: "https://example.invalid/project", authReconfigurationRequired: true }));
  const before = readFileSync(file);
  const readOnly = new VaultSync(root, undefined, {}, undefined, true);
  expect(() => readOnly.update({ branch: "notes" })).toThrow();
  expect(readFileSync(file)).toEqual(before);
  const sync = new VaultSync(root);
  expect(sync.update({ remote: "https://example.invalid/other" })).toEqual({
    ...DEFAULT_SYNC,
    remote: "https://example.invalid/other",
  });
  expect(JSON.parse(readFileSync(file, "utf8"))).not.toHaveProperty("authReconfigurationRequired");
  sync.dispose();
  readOnly.dispose();
});
