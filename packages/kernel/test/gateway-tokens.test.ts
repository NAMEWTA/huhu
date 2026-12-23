import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { stablePrincipal } from "@huhu/contracts";
import { Vault } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { GatewayTokens } from "../src/gateway-tokens.js";
import { TokenTable } from "../src/server/tokens.js";
import { WebSessions } from "../src/server/web-sessions.js";

const roots = new Set<string>();
const vaults = new Set<Vault>();
const sessions = new Set<WebSessions>();
const createdAt = "2026-12-05T00:00:00.000Z";

afterEach(async () => {
  for (const entry of sessions) entry.close();
  sessions.clear();
  for (const vault of vaults) await vault.close();
  vaults.clear();
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.clear();
});

async function open(root?: string) {
  const target = root ?? mkdtempSync(path.join(tmpdir(), "huhu-gateway-tokens-"));
  roots.add(target);
  const vault = await Vault.open(target, { create: root === undefined });
  vaults.add(vault);
  const file = path.join(vault.stateDir, "gateways.json");
  function runtime() {
    const table = new TokenTable();
    return { table, keys: new GatewayTokens(file, table, () => new Date(createdAt)) };
  }
  return {
    file,
    vault,
    runtime,
    async reopen() {
      await vault.close();
      vaults.delete(vault);
      return open(target);
    },
  };
}

const document = (file: string) => JSON.parse(readFileSync(file, "utf8")) as unknown;

test("两种 Key 只持久化哈希和元数据，真实 Vault 重开后按用途授予身份并取消撤销的会话", async () => {
  const first = await open();
  const { keys } = first.runtime();
  const web = keys.create({ name: "浏览器", purpose: "web" });
  const tool = keys.create({ name: "脚本", purpose: "tool" });
  const metadata = [
    { id: web.id, name: "浏览器", purpose: "web", createdAt },
    { id: tool.id, name: "脚本", purpose: "tool", createdAt },
  ];
  expect(keys.list()).toEqual(metadata);
  expect(document(first.file)).toEqual({
    format: 2,
    tokens: [web, tool].map(({ token }, index) => ({ ...metadata[index], hash: TokenTable.hashHex(token) })),
  });
  const stored = readFileSync(first.file, "utf8");
  expect(stored).not.toContain(web.token);
  expect(stored).not.toContain(tool.token);
  if (process.platform !== "win32") expect(statSync(first.file).mode & 0o777).toBe(0o600);

  const reopened = await first.reopen();
  const current = reopened.runtime();
  expect(current.keys.list()).toEqual(metadata);
  expect(current.table.principal(web.token)).toBeNull();
  expect(current.keys.authenticateKey(tool.token)).toBeNull();
  const caller = current.table.principal(tool.token);
  expect(caller).toMatchObject({ caller: "http", subject: tool.id, credentialId: tool.id });
  const sessionStore = new WebSessions({
    vaultId: reopened.vault.id,
    vaultInstance: reopened.vault.id,
    policy: {
      ttlMs: 20_000,
      maxSessionsPerKey: 2,
      maxSessions: 4,
      failuresPerAddress: { attempts: 3, windowMs: 2_000 },
      failuresGlobal: { attempts: 6, windowMs: 1_000 },
    },
    authenticateKey: (bearer) => current.keys.authenticateKey(bearer),
  });
  sessions.add(sessionStore);
  const listener = sessionStore.openGeneration("listener");
  const remoteAddress = "192.0.2.1";
  const origin = "http://127.0.0.1:4180";
  expect(listener.login({ origin, webKey: tool.token, remoteAddress })).toEqual({
    ok: false,
    status: 401,
    reason: "invalid-key",
  });
  const login = listener.login({ origin, webKey: web.token, remoteAddress });
  if (!login.ok) throw new Error("Expected a Web Key to open a session");
  expect(listener.authenticate(login.token)).toBe(login.principal);
  expect(stablePrincipal(login.principal.caller, login.principal.subject)).toEqual(["web", web.id]);
  const webAtAbort = vi.fn(() => document(reopened.file));
  login.principal.signal.addEventListener("abort", webAtAbort);
  const toolAtAbort = vi.fn(() => document(reopened.file));
  caller!.signal.addEventListener("abort", toolAtAbort);

  expect(current.keys.revoke(web.id)).toBe(true);
  expect(webAtAbort).toHaveReturnedWith({
    format: 2,
    tokens: [{ ...metadata[1], hash: TokenTable.hashHex(tool.token) }],
  });
  expect(caller!.signal.aborted).toBe(false);
  expect(listener.authenticate(login.token)).toBeNull();
  expect(current.keys.authenticateKey(web.token)).toBeNull();
  expect(current.keys.revoke(tool.id)).toBe(true);
  expect(toolAtAbort).toHaveReturnedWith({ format: 2, tokens: [] });
  expect(current.table.principal(tool.token)).toBeNull();
  expect(current.keys.revoke(tool.id)).toBe(false);
  const again = (await reopened.reopen()).runtime();
  expect(again.keys.list()).toEqual([]);
  expect(again.table.principal(tool.token)).toBeNull();
  expect(again.keys.authenticateKey(web.token)).toBeNull();
});

test("创建必须显式传有效用途和名称，错误请求不初始化文件", async () => {
  const f = await open();
  const { keys } = f.runtime();
  for (const input of [{ name: "遗漏用途" }, { name: "未知用途", purpose: "invalid" }, { name: "", purpose: "tool" }]) {
    expect(() => Reflect.apply(keys.create, keys, [input])).toThrow("名称和明确用途");
  }
  expect(existsSync(f.file)).toBe(false);
});

const toolBearer = "tool-format-fixture";
const webBearer = "web-format-fixture";
const toolEntry = {
  id: "tok-formattool",
  name: "Tool Fixture",
  purpose: "tool",
  hash: TokenTable.hashHex(toolBearer),
  createdAt,
};
const webEntry = {
  id: "tok-formatweb",
  name: "Web Fixture",
  purpose: "web",
  hash: TokenTable.hashHex(webBearer),
  createdAt,
};
const valid = { format: 2, tokens: [toolEntry, webEntry] };
const persistedMcp = { enabled: true, generation: "7707a84e-dc27-4888-a49d-fdb42f110892" };
const oldEntry = { id: toolEntry.id, name: toolEntry.name, hash: toolEntry.hash, createdAt };

test.each([
  { label: "损坏 JSON", bytes: Buffer.from('{"tokens": [') },
  { label: "非 UTF-8", bytes: Buffer.from([0xff]) },
  { label: "旧文件", value: { tokens: [oldEntry], mcp: { enabled: true, transport: "stdio" } }, old: true },
  { label: "未知版本", value: { ...valid, format: 3 }, old: true },
  { label: "缺用途", value: { ...valid, tokens: [toolEntry, oldEntry] } },
  { label: "错误用途", value: { ...valid, tokens: [{ ...webEntry, purpose: "desktop" }, toolEntry] } },
  { label: "复用 Key ID", value: { ...valid, tokens: [toolEntry, { ...webEntry, id: toolEntry.id }] } },
  { label: "复用哈希", value: { ...valid, tokens: [toolEntry, { ...webEntry, hash: toolEntry.hash }] } },
  { label: "明文字段", value: { ...valid, tokens: [toolEntry, { ...webEntry, token: "fixture" }] } },
  { label: "旧传输字段", value: { ...valid, mcp: { ...persistedMcp, transport: "http" } } },
  { label: "无 MCP 恢复代次", value: { ...valid, mcp: { enabled: true } } },
  { label: "旧 MCP 代次", value: { ...valid, mcp: { ...persistedMcp, generation: "legacy" } } },
])("拒绝 $label，保留原字节且整份文件零授权", async (testCase) => {
  const f = await open();
  const bytes = testCase.bytes ?? Buffer.from(JSON.stringify(testCase.value) + "\n");
  writeFileSync(f.file, bytes, { flag: "wx", mode: 0o600 });
  const { keys, table } = f.runtime();
  expect(table.principal(toolBearer)).toBeNull();
  expect(keys.authenticateKey(webBearer)).toBeNull();
  expect(keys.mcp()).toEqual({ enabled: false });
  expect(keys.mcpRecoveryGeneration()).toBeUndefined();
  expect(() => keys.list()).toThrow(testCase.old ? "删除该文件并重新创建 Key" : "格式 2 内容无效");
  expect(() => keys.create({ name: "不能覆盖", purpose: "tool" })).toThrow("gateways.json");
  expect(() => keys.revoke(toolEntry.id)).toThrow("gateways.json");
  expect(() => keys.setMcp(true)).toThrow("gateways.json");
  expect(readFileSync(f.file)).toEqual(bytes);
});

test.skipIf(process.platform === "win32")("合法内容的权限过宽也被拒，保留原件与权限", async () => {
  const f = await open();
  const bytes = Buffer.from(JSON.stringify({ ...valid, mcp: persistedMcp }));
  writeFileSync(f.file, bytes, { flag: "wx", mode: 0o600 });
  chmodSync(f.file, 0o644);
  const { keys, table } = f.runtime();
  expect(table.principal(toolBearer)).toBeNull();
  expect(keys.authenticateKey(webBearer)).toBeNull();
  expect(keys.mcpRecoveryGeneration()).toBeUndefined();
  expect(() => keys.list()).toThrow("权限不得宽于 0600");
  expect(() => keys.create({ name: "不能覆盖", purpose: "web" })).toThrow("权限不得宽于 0600");
  expect(readFileSync(f.file)).toEqual(bytes);
  expect(statSync(f.file).mode & 0o777).toBe(0o644);
});

test.skipIf(process.platform === "win32")("只打开普通文件，符号链接和目标均保持原样", async () => {
  const f = await open();
  const target = f.file + ".fixture-target";
  const bytes = Buffer.from(JSON.stringify(valid));
  writeFileSync(target, bytes, { flag: "wx", mode: 0o600 });
  symlinkSync(target, f.file);
  const { keys, table } = f.runtime();
  expect(table.principal(toolBearer)).toBeNull();
  expect(keys.authenticateKey(webBearer)).toBeNull();
  expect(() => keys.create({ name: "不能覆盖", purpose: "tool" })).toThrow("私有普通文件");
  expect(readFileSync(f.file)).toEqual(bytes);
  expect(readFileSync(target)).toEqual(bytes);
});

test("MCP 代次首次启用产生，重开与无变化设置复用，实际启停才旋转", async () => {
  const first = await open();
  const { keys } = first.runtime();
  const before = keys.mcpSignal();
  expect(keys.mcp()).toEqual({ enabled: false });
  expect(keys.mcpRecoveryGeneration()).toBeUndefined();
  keys.setMcp(true);
  const generation = keys.mcpRecoveryGeneration();
  expect(generation).toMatch(/^[a-f0-9-]{36}$/);
  expect(before.aborted).toBe(true);
  const live = (await first.reopen()).runtime().keys;
  const unchanged = live.mcpSignal();
  expect(live.mcpRecoveryGeneration()).toBe(generation);
  live.setMcp(true);
  expect(unchanged.aborted).toBe(false);
  live.setMcp(false);
  expect(unchanged.aborted).toBe(true);
  expect(live.mcpRecoveryGeneration()).toBeUndefined();
  live.setMcp(true);
  expect(live.mcpRecoveryGeneration()).not.toBe(generation);
});

test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
  "真实目录拒写时不登记、不撤销、不旋转",
  async () => {
    const f = await open();
    const { keys, table } = f.runtime();
    const web = keys.create({ name: "Web", purpose: "web" });
    const tool = keys.create({ name: "Tool", purpose: "tool" });
    keys.setMcp(true);
    const before = readFileSync(f.file);
    const directory = path.dirname(f.file);
    const mode = statSync(directory).mode & 0o777;
    const mcp = keys.mcpSignal();
    const toolSignal = table.principal(tool.token)!.signal;
    const webSignal = keys.authenticateKey(web.token)!.signal;
    const addHash = vi.spyOn(table, "addHash");
    try {
      chmodSync(directory, 0o500);
      expect(() => keys.create({ name: "新增 Tool", purpose: "tool" })).toThrow("无法保存 gateways.json");
      expect(() => keys.create({ name: "新增 Web", purpose: "web" })).toThrow("无法保存 gateways.json");
      expect(() => keys.revoke(tool.id)).toThrow("无法保存 gateways.json");
      expect(() => keys.revoke(web.id)).toThrow("无法保存 gateways.json");
      expect(() => keys.setMcp(false)).toThrow("无法保存 gateways.json");
      expect(addHash).not.toHaveBeenCalled();
      expect([mcp, toolSignal, webSignal].map(({ aborted }) => aborted)).toEqual([false, false, false]);
      expect(keys.list().map(({ id }) => id)).toEqual([web.id, tool.id]);
      expect(readFileSync(f.file)).toEqual(before);
    } finally {
      chmodSync(directory, mode);
      addHash.mockRestore();
    }
  },
);
