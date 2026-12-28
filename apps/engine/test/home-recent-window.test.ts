import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { z } from "zod";
import {
  CapabilityRegistry,
  defineCapability,
  Dispatcher,
  GatewayAudit,
  IdempotencyStore,
  KnowledgeAccessGate,
  type PluginManager,
} from "@huhu/kernel";
import type { Vault, VaultIndex } from "@huhu/vault";
import { registerHomeSummary } from "../src/boot-home-summary.js";

function home() {
  const dir = mkdtempSync(join(tmpdir(), "huhu-home-window-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const times = new Map([
    ["old.md", 1],
    ["tie-b.md", 4],
    ["private.md", 8],
    ["spare.md", 2],
    ["new.md", 6],
    ["tie-a.md", 4],
    ["hidden-id.md", 7],
    ["four.md", 3],
  ]);
  const rows = [...times.keys()].map((path) => ({
    path,
    title: path,
    id: path === "hidden-id.md" ? "src-secret" : null,
  }));
  for (const row of rows) writeFileSync(join(dir, row.path), row.title);
  const visits: string[] = [];
  const reads: string[] = [];
  const scope = { scopeId: "scope-home" };
  const blocked = new Set(["private.md"]);
  const policy = { revokeNew: false, failList: false, revokeList: false };
  const choices: Record<string, boolean> = {
    "home.summary": true,
    "home.notes.recent": true,
    "notes.list": true,
    "notes.read": true,
  };
  const knowledgeAccess = new KnowledgeAccessGate(
    dir,
    () => ({
      active: true,
      available: true,
      roots: [],
      grants: [{ subject: "reader", scope, purposes: ["recall"] }],
      scopedSources: [{ id: "src-secret", scope, purposes: ["recall"] }],
      paths: [],
      allowUnregistered(path) {
        visits.push(path);
        if (blocked.has(path)) return false;
        if (path === "new.md" && policy.revokeNew) blocked.add(path);
        return true;
      },
    }),
    () => [scope.scopeId],
  );
  const registry = new CapabilityRegistry();
  registry.register(
    defineCapability({
      name: "notes.list",
      plugin: "notes",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      input: z.object({ filter: z.literal("all") }),
      output: z.array(z.object({ path: z.string(), title: z.string().min(1), id: z.string().nullable() })),
      handler: () => (policy.failList ? [...rows, { path: "invalid.md", title: "", id: null }] : rows),
    }),
  );
  registry.register(
    defineCapability({
      name: "notes.read",
      plugin: "notes",
      scope: "read",
      exposable: true,
      defaultExposed: false,
      input: z.object({ path: z.string() }),
      output: z.object({ text: z.string() }),
      handler: (_, { path }) => {
        reads.push(path);
        if (policy.revokeList) choices["notes.list"] = false;
        return { text: "body " + path };
      },
    }),
  );
  const dispatcher = new Dispatcher({
    registry,
    knowledgeAccess,
    isPluginEnabled: () => true,
    toolAccess: () => ({ state: "ready", revision: 1, choices }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
    audit: new GatewayAudit(join(dir, "audit.ndjson")),
    idempotency: new IdempotencyStore(join(dir, "idem.ndjson")),
  });
  registerHomeSummary(
    registry,
    { id: "v", info: { name: "demo" } } as Vault,
    { entry: (path: string) => ({ mtimeMs: times.get(path) }) } as unknown as VaultIndex,
    { status: () => ({ desiredEnabled: true }), isEnabled: () => true } as unknown as PluginManager,
    { current: dispatcher },
  );
  const call = (capability: string, input = {}) =>
    dispatcher.call("cli", { capability, input, requestId: "same-id" }, new AbortController().signal, "guest");
  const recent = () => call("home.notes.recent");
  const web = (subject: string) =>
    dispatcher.call(
      "web:workbench",
      { capability: "home.notes.recent", input: {}, requestId: "same-id" },
      new AbortController().signal,
      subject,
    );
  function afterListCheck(change: () => void) {
    const project = knowledgeAccess.project.bind(knowledgeAccess);
    knowledgeAccess.project = (...args) => {
      const result = project(...args);
      if (args[1] === "notes.list" && args[4]) change();
      return result;
    };
  }
  return { call, web, recent, visits, reads, choices, blocked, policy, afterListCheck, times };
}

test("最近笔记先判路径和 ID，再取四篇，同时间沿用原顺序，完整列表和概览仍含旧笔记", async () => {
  const { recent, visits, reads, call } = home();
  const paths = ["new.md", "tie-b.md", "tie-a.md", "four.md"];
  expect(await recent()).toMatchObject({ ok: true, data: paths.map((path) => ({ path, snippet: "body " + path })) });
  expect(reads).toEqual(paths);
  expect(visits).toContain("private.md");
  expect(visits).toContain("hidden-id.md");
  // The first filter must still check every row. Delivery can stop after four visible notes.
  for (const tail of ["spare.md", "old.md"]) expect(visits.filter((path) => path === tail)).toHaveLength(1);
  const full = ["old.md", "tie-b.md", "spare.md", "new.md", "tie-a.md", "four.md"];
  expect(await call("notes.list", { filter: "all", recentNotes: true })).toMatchObject({
    ok: true,
    data: full.map((path) => ({ path })),
  });
  expect(await call("home.summary")).toMatchObject({ ok: true, data: { notes: full.length } });
});

test("Web 两个主体并发复用请求标识，各自按来源授权选出四篇", async () => {
  const { web } = home();
  const [reader, guest] = await Promise.all([web("reader"), web("guest")]);
  expect(reader).toMatchObject({
    ok: true,
    data: ["hidden-id.md", "new.md", "tie-b.md", "tie-a.md"].map((path) => ({ path })),
  });
  expect(guest).toMatchObject({
    ok: true,
    data: ["new.md", "tie-b.md", "tie-a.md", "four.md"].map((path) => ({ path })),
  });
  expect(JSON.stringify(guest)).not.toContain("hidden-id.md");
});

test("首筛后撤权仍按交付投影补位，重新授权不复用上次判断", async () => {
  const { recent, policy, reads, blocked } = home();
  policy.revokeNew = true;
  const paths = ["tie-b.md", "tie-a.md", "four.md", "spare.md"];
  expect(await recent()).toMatchObject({ ok: true, data: paths.map((path) => ({ path })) });
  expect(reads).toEqual(paths);
  blocked.delete("new.md");
  policy.revokeNew = false;
  expect(await recent()).toMatchObject({
    ok: true,
    data: ["new.md", ...paths.slice(0, 3)].map((path) => ({ path })),
  });
});

test("列表完整输出校验、独立授权和正文返回前撤权仍生效", async () => {
  const { recent, policy, choices, reads } = home();
  choices["notes.list"] = false;
  expect(await recent()).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
  choices["notes.list"] = true;
  policy.failList = true;
  expect(await recent()).toMatchObject({ ok: false, error: { code: "INTERNAL" } });
  expect(reads).toEqual([]);
  policy.failList = false;
  policy.revokeList = true;
  expect(await recent()).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  expect(reads.length).toBeGreaterThan(0);
});

test("首次未获准的旧行不能在交付前重新授权时补位", async () => {
  const { recent, afterListCheck, blocked, reads } = home();
  blocked.add("spare.md");
  afterListCheck(() => {
    blocked.add("new.md");
    blocked.delete("spare.md");
  });
  const paths = ["tie-b.md", "tie-a.md", "four.md", "old.md"];
  expect(await recent()).toMatchObject({ ok: true, data: paths.map((path) => ({ path })) });
  expect(reads).toEqual(paths);
});

test("首次过滤后更新的笔记按交付时的索引排序", async () => {
  const { recent, afterListCheck, times, reads } = home();
  afterListCheck(() => {
    times.set("old.md", 11);
  });
  const paths = ["old.md", "new.md", "tie-b.md", "tie-a.md"];
  expect(await recent()).toMatchObject({ ok: true, data: paths.map((path) => ({ path })) });
  expect(reads).toEqual(paths);
});
