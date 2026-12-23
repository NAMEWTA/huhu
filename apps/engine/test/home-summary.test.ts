import { CapabilityRegistry, type CapabilityContext, type Dispatcher, type PluginManager } from "@huhu/kernel";
import type { Vault, VaultIndex } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { registerHomeSummary } from "../src/boot-home-summary.js";

function summary(call: unknown, disabled: string[] = []) {
  const registry = new CapabilityRegistry();
  const plugins = { isEnabled: (id: string) => !disabled.includes(id) } as PluginManager;
  registerHomeSummary(
    registry,
    { id: "v", info: { name: "demo" } } as Vault,
    { entry: () => undefined } as unknown as VaultIndex,
    plugins,
    { current: { call } as Dispatcher },
  );
  const ctx: CapabilityContext = {
    requestId: "request",
    caller: "web:session",
    subject: "reader",
    signal: new AbortController().signal,
  };
  const def = registry.get("home.summary")!;
  return { ctx, read: async () => def.output.parse(await def.handler(ctx, {})) };
}
test("四路读取并行发起，正文按相同主体另行鉴权", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const call = vi.fn(
    async (_actor: string, { capability }: { capability: string }, _signal: AbortSignal, _subject: string) => {
      await gate;
      if (capability === "notes.read") return { ok: false, error: { code: "PERMISSION_DENIED" } };
      return {
        ok: true,
        data:
          capability === "notes.list"
            ? [{ path: "note.md", title: "note" }]
            : capability === "tasks.list"
              ? [{ id: "one" }]
              : { enabled: 2 },
      };
    },
  );
  const { ctx, read } = summary(call);
  const pending = read();
  expect(call.mock.calls.map(([, q]) => q)).toEqual([
    { requestId: "request", capability: "tasks.list", input: { status: ["open"] } },
    { requestId: "request", capability: "tasks.list", input: { category: "today", status: ["open"] } },
    { requestId: "request", capability: "notes.list", input: { filter: "all" } },
    { requestId: "request", capability: "automations.plans.summary", input: {} },
  ]);
  release();
  expect(await pending).toMatchObject({
    tasksOpen: 1,
    tasksToday: 1,
    notes: 1,
    plansEnabled: 2,
    recentNotes: [{ snippet: "" }],
    status: { notes: "ok", recentNotes: "denied" },
  });
  expect(call).toHaveBeenCalledTimes(5);
  for (const [actor, , signal, subject] of call.mock.calls)
    expect([actor, signal, subject]).toEqual([ctx.caller, ctx.signal, ctx.subject]);
});
test("停用不派发、无权不读正文，失败与可用的零条结果分开标记", async () => {
  const call = vi.fn(
    async (_actor: string, { capability, input }: { capability: string; input: { category?: string } }) => {
      if (capability === "notes.list") return { ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } };
      if (input.category) return { ok: false, error: { code: "INTERNAL" } };
      return { ok: true, data: [] };
    },
  );
  const { read } = summary(call, ["automations"]);
  expect(await read()).toMatchObject({
    enabled: { tasks: true, notes: false, automations: false },
    recentNotes: [],
    status: {
      tasksOpen: "ok",
      tasksToday: "unavailable",
      notes: "denied",
      recentNotes: "denied",
      plansEnabled: "disabled",
    },
  });
  expect(call).toHaveBeenCalledTimes(3);
});
