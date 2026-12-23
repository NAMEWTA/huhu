import { HuhuError, type Caller } from "@huhu/contracts";
import {
  defineCapability,
  registerHomeCapabilities,
  registerKernelCapability,
  type CapabilityContext,
  type CapabilityRegistry,
  type Dispatcher,
  type EventBus,
  type HomeStore,
  type PluginManager,
} from "@huhu/kernel";
import type { Vault, VaultIndex } from "@huhu/vault";
import { builtinEnginePlugins } from "./builtin-engine-registry.js";
import { z } from "zod";

export function registerHomeSummary(
  registry: CapabilityRegistry,
  vault: Vault,
  index: VaultIndex,
  plugins: PluginManager,
  dispatcherRef: { current?: Dispatcher },
) {
  const RecentNote = z.object({
    path: z.string(),
    title: z.string(),
    folder: z.string(),
    updatedAt: z.string(),
    snippet: z.string(),
  });
  const recentNotes = async (
    notes: { path: string; title: string }[],
    readText: (relative: string) => Promise<string>,
  ) => {
    const updated = (relative: string) => index.entry(relative)?.mtimeMs ?? 0;
    const recent = [...notes].sort((left, right) => updated(right.path) - updated(left.path)).slice(0, 4);
    return Promise.all(
      recent.map(async ({ path: relative, title }) => ({
        path: relative,
        title,
        folder: relative.includes("/") ? relative.slice(0, relative.lastIndexOf("/")) : "根目录",
        updatedAt: new Date(updated(relative)).toISOString(),
        snippet: (await readText(relative))
          .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "")
          .replace(/[#*`>[\]]/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 62),
      })),
    );
  };
  const callHomeDependency = (ctx: CapabilityContext, capability: string, input: unknown) => {
    const principal = ctx.session ? { identity: ctx.session, signal: ctx.signal } : (ctx.subject ?? ctx.caller);
    return dispatcherRef.current?.call(
      ctx.caller as Caller,
      { capability, input, requestId: ctx.requestId },
      ctx.signal,
      principal,
    );
  };
  // 首页的委托读取和响应投影都复核调用者的当前授权。
  registerKernelCapability(registry, {
    name: "home.notes.recent",
    plugin: "kernel",
    scope: "read",
    risk: "high",
    exposable: true,
    defaultExposed: false,
    input: z.object({}),
    output: z.array(RecentNote),
    handler: async (hc) => {
      const notes = await callHomeDependency(hc, "notes.list", { filter: "all" });
      if (!notes) throw new HuhuError("INTERNAL", "笔记读取暂不可用");
      if (!notes.ok) throw new HuhuError(notes.error.code, notes.error.message);
      return recentNotes(notes.data as { path: string; title: string }[], async (relative) => {
        const result = await callHomeDependency(hc, "notes.read", { path: relative });
        return result?.ok ? (result.data as { text: string }).text : "";
      });
    },
  });
  const availability = z.enum(["ok", "disabled", "denied", "unavailable"]);
  registry.register(
    defineCapability({
      name: "home.summary",
      plugin: "kernel",
      scope: "read",
      exposable: true,
      defaultExposed: true,
      input: z.object({}),
      output: z.object({
        vault: z.object({ id: z.string(), name: z.string() }),
        tasksToday: z.number(),
        tasksOpen: z.number(),
        notes: z.number(),
        plansEnabled: z.number(),
        recentNotes: z.array(RecentNote),
        status: z.object({
          tasksOpen: availability,
          tasksToday: availability,
          notes: availability,
          plansEnabled: availability,
          recentNotes: availability,
        }),
        enabled: z.object({ tasks: z.boolean(), notes: z.boolean(), automations: z.boolean(), homecli: z.boolean() }),
      }),
      handler: async (hc) => {
        const ask = async <T>(
          cap: string,
          input: unknown,
        ): Promise<{ status: z.infer<typeof availability>; data?: T }> => {
          if (!plugins.isEnabled(cap.split(".")[0]!)) return { status: "disabled" } as const;
          const r = await callHomeDependency(hc, cap, input);
          if (r?.ok) return { status: "ok", data: r.data as T } as const;
          if (r && ["PERMISSION_DENIED", "CAPABILITY_NOT_EXPOSED"].includes(r.error.code))
            return { status: "denied" } as const;
          return { status: "unavailable" } as const;
        };
        const [open, today, list, plans] = await Promise.all([
          ask<{ id: string }[]>("tasks.list", { status: ["open"] }),
          ask<{ id: string }[]>("tasks.list", { category: "today", status: ["open"] }),
          ask<{ path: string; title: string }[]>("notes.list", { filter: "all" }),
          ask<{ enabled: number }>("automations.plans.summary", {}),
        ]);
        let snippets: z.infer<typeof availability> = list.status;
        const recent = await recentNotes(list.data ?? [], async (relative) => {
          const note = await ask<{ text: string }>("notes.read", { path: relative });
          if (!note.data && snippets !== "denied") snippets = note.status;
          return note.data?.text ?? "";
        });
        hc.assertCapabilityCurrent?.();
        const tasks = plugins.isEnabled("tasks");
        const notes = plugins.isEnabled("notes");
        const automations = plugins.isEnabled("automations");
        return {
          vault: { id: vault.id, name: vault.info.name },
          tasksToday: today.data && tasks ? today.data.length : 0,
          tasksOpen: open.data && tasks ? open.data.length : 0,
          notes: list.data && notes ? list.data.length : 0,
          plansEnabled: plans.data && automations ? plans.data.enabled : 0,
          recentNotes: notes ? recent : [],
          status: {
            tasksOpen: tasks ? open.status : "disabled",
            tasksToday: tasks ? today.status : "disabled",
            notes: notes ? list.status : "disabled",
            plansEnabled: automations ? plans.status : "disabled",
            recentNotes: notes ? snippets : "disabled",
          },
          enabled: {
            tasks: tasks && open.status === "ok",
            notes: notes && list.status === "ok",
            automations: automations && plans.status === "ok",
            homecli: plugins.isEnabled("homecli"),
          },
        };
      },
    }),
  );
}

export function registerHomeWidgets(registry: CapabilityRegistry, home: HomeStore, vault: Vault, events: EventBus) {
  const widgets = builtinEnginePlugins
    .flatMap(({ homeWidget }) => (homeWidget ? [homeWidget] : []))
    .sort((a, b) => a.order - b.order);
  registerHomeCapabilities(
    registry,
    home,
    vault,
    widgets.map(({ definition }) => definition),
    () => {
      events.publish("entity.changed", { kind: "home-dashboard", id: "home", op: "updated" });
    },
  );
}
