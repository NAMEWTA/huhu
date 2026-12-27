import { randomUUID } from "node:crypto";
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Caller, CapabilityResult, McpSessionPrincipal } from "@huhu/contracts";
import { OperationLog, Vault, VaultIndex } from "@huhu/vault";
import { assert, expect, test, vi } from "vitest";
import {
  CapabilityRegistry,
  Dispatcher,
  GatewayAudit,
  IdempotencyStore,
  KnowledgeAccessGate,
  type KnowledgeAccessState,
  registerVaultCapabilities,
} from "../src/index.js";

const temporary = () => mkdtempDisposableSync(path.join(tmpdir(), "huhu-agents-boundary-"));
const purpose = "workbench-files";
const folder = ".agents/个人";
const file = folder + "/SKILL.md";
const sibling = ".agents-extra/说明.md";
const privateText = "privateagentinstruction";
const ordinary = "Projects/普通.md";
const scope = { scopeId: "scope-examplea", projectId: "a" };
const web = "web:scope-a";
const dirLink = (target: string, link: string) =>
  symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
function put(root: string, rel: string, body = privateText) {
  const target = path.join(root, rel);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, body);
  return target;
}

async function fixture(root: string, readOnly = false) {
  const vault = await Vault.open(root, readOnly ? { readOnly: true } : { create: true });
  const index = new VaultIndex(root);
  const registry = new CapabilityRegistry();
  registerVaultCapabilities(registry, vault, index);
  const policy: KnowledgeAccessState = {
    active: true,
    available: true,
    roots: [],
    paths: [{ path: ordinary, scope, state: "admitted", purposes: ["recall"] }],
    grants: [{ subject: web, scope, purposes: ["recall"] }],
  };
  const dispatcher = new Dispatcher({
    registry,
    readOnly,
    knowledgeAccess: new KnowledgeAccessGate(
      root,
      () => policy,
      () => [scope.scopeId],
    ),
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: () => true,
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
    toolAccess: () => ({
      state: "ready",
      revision: 1,
      choices: Object.fromEntries(registry.list().map((def) => [def.name, true])),
    }),
  });
  const as =
    (caller: Caller, subject: string | McpSessionPrincipal = caller) =>
    (capability: string, input: object) =>
      dispatcher.call(
        caller,
        { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
        undefined,
        subject,
      );
  return {
    vault,
    index,
    policy,
    as,
    call: as("desktop"),
    async [Symbol.asyncDispose]() {
      try {
        await index.close();
      } finally {
        await vault.close();
      }
    },
  };
}

function denied(result: CapabilityResult<unknown>) {
  expect(result).toMatchObject({ ok: false });
  expect(result).not.toHaveProperty("data");
  expect(JSON.stringify(result)).not.toContain(privateText);
}

test("B06 同库受限 Web 不能以通用列举、正文或物理别名绕过技能权限，普通授权保持有效", async () => {
  using dir = temporary();
  await using f = await fixture(dir.path);
  put(dir.path, file);
  put(dir.path, sibling, "ordinary sibling");
  put(dir.path, ordinary, "allowed source");
  dirLink(path.join(dir.path, folder), path.join(dir.path, "alias"));
  const read = f.as(web);
  const workbench = { dir: folder, purpose };
  expect(await f.call("vault.agents.readText", { path: file })).toMatchObject({
    ok: true,
    data: { text: privateText },
  });
  expect(await read("vault.readFile", { path: ordinary })).toMatchObject({
    ok: true,
    data: { text: "allowed source" },
  });
  denied(await f.as("web:scope-b")("vault.readFile", { path: ordinary }));
  expect(await read("vault.readFile", { path: sibling })).toMatchObject({
    ok: true,
    data: { text: "ordinary sibling" },
  });
  const peers = await read("vault.list", { dir: ".agents-extra", purpose });
  assert(peers.ok);
  expect(peers.data).toMatchObject({ entries: [{ path: sibling }] });
  expect(JSON.stringify(peers.data)).not.toContain("agentsAccess");
  denied(await f.call("vault.agents.readText", { path: sibling }));
  denied(await read("vault.list", workbench));
  denied(await read("vault.agents.readText", { path: file }));
  denied(await read("vault.agents.inspectPreview", { path: file }));
  for (const target of [file, "alias/SKILL.md", ".AgEnTs/个人/SKILL.md"]) {
    denied(await read("vault.readFile", { path: target }));
    denied(await read("vault.list", { dir: path.posix.dirname(target), includeProtected: true }));
  }
  for (const input of [
    { dir: "", purpose },
    { dir: "", includeProtected: true },
  ]) {
    const page = await read("vault.list", input);
    expect(page).toMatchObject({
      ok: true,
      data: { entries: expect.not.arrayContaining([expect.objectContaining({ path: ".agents" })]) },
    });
  }
  f.policy.active = false;
  expect(await read("vault.agents.readText", { path: file })).toMatchObject({
    ok: true,
    data: { readOnly: true, text: privateText },
  });
  expect(await read("vault.list", workbench)).toMatchObject({ ok: true, data: { entries: [{ path: file }] } });
});

test("B06 已读出技能正文但返回前转为受限主体，原结果不可交付", async () => {
  using dir = temporary();
  await using f = await fixture(dir.path);
  put(dir.path, file);
  f.policy.active = false;
  const actual = f.vault.files.abs.bind(f.vault.files);
  const observe = vi.spyOn(f.vault.files, "abs").mockImplementation((value) => {
    const target = actual(value);
    // The descriptor and its rechecks are synchronous. Revoke on the first
    // microtask before Dispatcher delivers the completed handler response.
    if (value === file)
      queueMicrotask(() => {
        f.policy.active = true;
      });
    return target;
  });
  try {
    const response = await f.as(web)("vault.agents.readText", { path: file });
    expect(observe).toHaveBeenCalledWith(file);
    expect(f.policy.active).toBe(true);
    denied(response);
  } finally {
    observe.mockRestore();
  }
  denied(await f.as(web)("vault.agents.readText", { path: file }));
  expect(await f.call("vault.agents.readText", { path: file })).toMatchObject({
    ok: true,
    data: { text: privateText },
  });
});

test("B06 已生成技能目录页后撤权，不交付旧计数和含保护路径的游标", async () => {
  using dir = temporary();
  await using f = await fixture(dir.path);
  put(dir.path, file);
  put(dir.path, ordinary);
  const read = f.as(web);
  for (const limit of [1, 50]) {
    f.policy.active = false;
    const input = { dir: "", purpose, limit };
    const original = await read("vault.list", input);
    expect(original).toMatchObject({
      ok: true,
      data:
        limit === 1
          ? { nextCursor: "0:.agents" }
          : { entries: expect.arrayContaining([expect.objectContaining({ path: ".agents" })]) },
    });
    // The active kernel handler enumerates synchronously, then the dispatcher
    // yields before output projection. Change only the scope restriction.
    const pending = read("vault.list", input);
    f.policy.active = true;
    denied(await pending);
    expect(await read("vault.list", input)).toMatchObject({
      ok: true,
      data: { entries: [{ path: "Projects" }], total: 1, counts: { dirs: 1, files: 0 } },
    });
  }
});

test.each([{ purpose }, { includeProtected: true }])(
  "B06 撤权时末页即使只有可见文件夹也不能交付旧总数 %j",
  async (projection) => {
    using dir = temporary();
    await using f = await fixture(dir.path);
    put(dir.path, file);
    put(dir.path, ordinary);
    const read = f.as(web);
    // 通用受保护列表还包含 .huhu，工作台文件列表不包含。
    const other = "includeProtected" in projection ? [{ path: ".huhu" }] : [];
    const limit = 1 + other.length;
    const input = { dir: "", limit, ...projection };
    f.policy.active = false;
    const first = await read("vault.list", input);
    assert(first.ok);
    const cursor = other.length ? "0:.huhu" : "0:.agents";
    expect(first.data).toMatchObject({ entries: [{ path: ".agents" }, ...other], nextCursor: cursor });
    expect(first.data).not.toHaveProperty("total");
    expect(first.data).not.toHaveProperty("counts");
    const page = { ...input, cursor };
    const total = limit + 1;
    expect(await read("vault.list", page)).toMatchObject({
      ok: true,
      data: { entries: [{ path: "Projects" }], total, counts: { dirs: total, files: 0 } },
    });
    const pending = read("vault.list", page);
    f.policy.active = true;
    denied(await pending);
    expect(await read("vault.list", input)).toMatchObject({
      ok: true,
      data: { entries: [...other, { path: "Projects" }], total: limit, counts: { dirs: limit, files: 0 } },
    });
  },
);

test("B06 文件树排除保护段、循环、越界和硬链接，冷建及增量检索均不收录技能正文", async () => {
  using dir = temporary();
  const root = path.join(dir.path, "vault");
  mkdirSync(root);
  await using f = await fixture(root);
  put(root, file);
  put(root, ordinary, "visibleordinaryword");
  const excluded = [".git", ".HuHu", ".agents", "node_modules", ".huhu-create-staged"];
  for (const segment of excluded) put(root, folder + "/" + segment + "/SKILL.md");
  const outside = put(dir.path, "outside/SKILL.md");
  dirLink(path.dirname(outside), path.join(root, folder, "outside"));
  dirLink(path.join(root, ".agents"), path.join(root, folder, "cycle"));
  dirLink(path.join(root, "Projects"), path.join(root, folder, "internal"));
  const hard = folder + "/linked.md";
  linkSync(outside, path.join(root, hard));
  linkSync(outside, path.join(root, "Projects/hard.md"));
  expect(await f.call("vault.list", { dir: folder, purpose })).toMatchObject({
    ok: true,
    data: { total: 1, counts: { files: 1, dirs: 0 }, entries: [{ path: file, agentsAccess: "text" }] },
  });
  denied(await f.call("vault.list", { dir: folder, purpose, includeProtected: true }));
  for (const segment of [...excluded, "outside", "cycle", "internal"]) {
    const prefix = folder + "/" + segment;
    const target =
      prefix + (segment === "cycle" ? "/个人/SKILL.md" : segment === "internal" ? "/普通.md" : "/SKILL.md");
    denied(await f.call("vault.list", { dir: prefix, purpose }));
    denied(await f.call("vault.agents.readText", { path: target }));
    denied(await f.call("vault.agents.inspectPreview", { path: target }));
    denied(await f.call("vault.agents.createText", { path: prefix + "/new.md" }));
    expect(existsSync(path.join(root, prefix, "new.md"))).toBe(false);
  }
  denied(await f.call("vault.agents.readText", { path: hard }));
  denied(await f.call("vault.agents.inspectPreview", { path: hard }));
  expect(readFileSync(outside, "utf8")).toBe(privateText);
  expect(await f.index.build()).toBe(true);
  const checkSearch = async () => {
    expect(await f.call("vault.indexEntries", { prefix: ".agents/" })).toMatchObject({ ok: true, data: [] });
    expect(await f.call("vault.search", { query: privateText })).toMatchObject({
      ok: true,
      data: { indexing: false, hits: [] },
    });
    expect(await f.call("vault.search", { query: "visibleordinaryword" })).toMatchObject({
      ok: true,
      data: { indexing: false, hits: [{ path: ordinary }] },
    });
  };
  await checkSearch();
  const added = folder + "/追加.md";
  put(root, added);
  f.index.applyChanges([
    { path: added, change: "created" },
    { path: file, change: "modified" },
  ]);
  await checkSearch();
});

test("B06 外部 CLI 与真实 MCP 主体即使工具开放也不能伪造工作台用途或写入技能", async () => {
  using dir = temporary();
  await using f = await fixture(dir.path);
  put(dir.path, file);
  put(dir.path, "public.md", "public fixture");
  f.policy.active = false;
  const http = f.as("http", {
    signal: new AbortController().signal,
    identity: {
      caller: "http",
      entry: "mcp-http",
      credentialId: "fixture-credential",
      clientSessionId: "fixture-session",
      vaultInstance: f.vault.id,
      serviceGeneration: "fixture",
    },
  });
  for (const call of [f.as("cli"), http]) {
    expect(await call("vault.readFile", { path: "public.md" })).toMatchObject({
      ok: true,
      data: { text: "public fixture" },
    });
    denied(await call("vault.list", { dir: "", purpose }));
    denied(await call("vault.list", { dir: folder, includeProtected: true }));
    denied(await call("vault.readFile", { path: file }));
    denied(await call("vault.agents.readText", { path: file }));
    denied(await call("vault.agents.createText", { path: folder + "/new.md" }));
  }
  expect(existsSync(path.join(dir.path, folder, "new.md"))).toBe(false);
  expect(readFileSync(path.join(dir.path, file), "utf8")).toBe(privateText);
});

test("B06 技能保存提交前撤权与只读重开都不改动原实体和已确认版本", async () => {
  using dir = temporary();
  const owned = folder + "/新建.md";
  let version: string;
  {
    await using f = await fixture(dir.path);
    mkdirSync(path.join(dir.path, folder), { recursive: true });
    const created = await f.call("vault.agents.createText", { path: owned });
    assert(created.ok);
    version = (created.data as { version: string }).version;
    const update = { path: owned, expectedVersion: version, text: "不可提交" };
    const run = OperationLog.prototype.run;
    const change = vi.spyOn(OperationLog.prototype, "run").mockImplementationOnce(function (
      this: OperationLog,
      opId,
      kind,
      steps,
      hooks,
    ) {
      return run.call(this, opId, kind, steps, {
        ...hooks,
        afterPrepare: () => {
          hooks?.afterPrepare?.();
          f.policy.available = false;
        },
      });
    });
    try {
      denied(await f.call("vault.agents.saveText", update));
      expect(change).toHaveBeenCalledOnce();
      expect(f.policy.available).toBe(false);
      expect(readFileSync(path.join(dir.path, owned), "utf8")).toBe("");
    } finally {
      change.mockRestore();
    }
    f.policy.available = true;
    expect(await f.call("vault.agents.readText", { path: owned })).toMatchObject({
      ok: true,
      data: { version, text: "", readOnly: false, origin: "created-local" },
    });
    denied(await f.as(web)("vault.agents.saveText", update));
  }
  await using reopened = await fixture(dir.path, true);
  expect(await reopened.call("vault.agents.readText", { path: owned })).toMatchObject({
    ok: true,
    data: { version, text: "", readOnly: true, origin: "created-local" },
  });
  denied(await reopened.call("vault.agents.saveText", { path: owned, expectedVersion: version, text: "只读" }));
  expect(readFileSync(path.join(dir.path, owned), "utf8")).toBe("");
});
