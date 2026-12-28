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
  const updated = (relative: string) => index.entry(relative)?.mtimeMs ?? 0;
  const recentQuery = { limit: 4, updated };
  const recentNotes = async (
    notes: { path: string; title: string }[],
    readText: (relative: string) => Promise<string>,
  ) => {
    const recent = [...notes]
      .sort((left, right) => updated(right.path) - updated(left.path))
      .slice(0, recentQuery.limit);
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
  const callHomeDependency = (
    ctx: CapabilityContext,
    capability: string,
    input: unknown,
    recent?: typeof recentQuery,
  ) => {
    const principal = ctx.session ? { identity: ctx.session, signal: ctx.signal } : (ctx.subject ?? ctx.caller);
    return dispatcherRef.current?.call(
      ctx.caller as Caller,
      { capability, input, requestId: ctx.requestId },
      ctx.signal,
      principal,
      recent,
    );
  };
  const selected = (id: string) => plugins.status(id)?.desiredEnabled === true;
  // Reuse the dispatcher's live policy, including per-caller tool selection and plugin grants.
  // Checking the outer summary alone does not authorize a previously completed child read.
  const access = (ctx: CapabilityContext) => {
    ctx.assertCapabilityCurrent?.();
    const current = new Set(dispatcherRef.current?.discover(ctx.caller as Caller).map((def) => def.name));
    return (cap: string) => {
      const plugin = cap.split(".")[0]!;
      if (!selected(plugin)) return "disabled";
      if (!plugins.isEnabled(plugin) || !dispatcherRef.current) return "unavailable";
      return current.has(cap) ? "ok" : "denied";
    };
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
      const notes = await callHomeDependency(hc, "notes.list", { filter: "all" }, recentQuery);
      if (!notes) throw new HuhuError("INTERNAL", "笔记读取暂不可用");
      if (!notes.ok) throw new HuhuError(notes.error.code, notes.error.message);
      const recent = await recentNotes(notes.data as { path: string; title: string }[], async (relative) => {
        const result = await callHomeDependency(hc, "notes.read", { path: relative });
        return result?.ok ? (result.data as { text: string }).text : "";
      });
      const check = access(hc);
      if (check("notes.list") !== "ok") throw new HuhuError("PERMISSION_DENIED", "笔记列表不再可用");
      return check("notes.read") === "ok" ? recent : recent.map((note) => ({ ...note, snippet: "" }));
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
          const id = cap.split(".")[0]!;
          if (!selected(id)) return { status: "disabled" };
          if (!plugins.isEnabled(id)) return { status: "unavailable" };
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
        const check = access(hc);
        const final = (cap: string, status: z.infer<typeof availability>) => {
          const now = check(cap);
          return now === "ok" ? status : now;
        };
        const notes = final("notes.list", list.status);
        const status = {
          tasksOpen: final("tasks.list", open.status),
          tasksToday: final("tasks.list", today.status),
          notes,
          plansEnabled: final("automations.plans.summary", plans.status),
          recentNotes: notes === "ok" && recent.length ? final("notes.read", snippets) : notes,
        };
        return {
          vault: { id: vault.id, name: vault.info.name },
          tasksToday: status.tasksToday === "ok" ? today.data!.length : 0,
          tasksOpen: status.tasksOpen === "ok" ? open.data!.length : 0,
          notes: notes === "ok" ? list.data!.length : 0,
          plansEnabled: status.plansEnabled === "ok" ? plans.data!.enabled : 0,
          recentNotes:
            notes !== "ok"
              ? []
              : status.recentNotes === "ok"
                ? recent
                : recent.map((note) => ({ ...note, snippet: "" })),
          status,
          enabled: {
            tasks: selected("tasks"),
            notes: selected("notes"),
            automations: selected("automations"),
            homecli: selected("homecli"),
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
    (kind) => {
      events.publish("entity.changed", { kind, id: "home", op: "updated" });
    },
  );
}
