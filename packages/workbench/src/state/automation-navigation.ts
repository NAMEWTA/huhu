import { PlanOccurrenceLinkSchema, type PlanOccurrenceLink, type PlanSource } from "@huhu/contracts";
import type { ModuleEntryIntent, ModuleProps } from "../contributions.js";
import { randomUuidV4, type EngineClient } from "../engine-client/client.js";
import { captureTransientIntentSource } from "./open-request.js";
export type { PlanOccurrenceLink } from "@huhu/contracts";

export function createPlanIntentId(): string {
  return randomUuidV4();
}

const planKeys = ["automation-vault", "automation-plan"] as const;
const occurrenceKeys = ["occurrence-vault", "occurrence-plan", "occurrence-id"] as const;
export const automationParams = [...planKeys, ...occurrenceKeys];

/** 仅在桌面已离开模块或确认换库时撤下地址。保留页签自己的选择，不触发详情关闭。 */
export function clearDesktopAutomationLinks(keepVaultId?: string): void {
  const url = new URL(window.location.href);
  for (const keys of [planKeys, occurrenceKeys]) {
    if (keepVaultId && url.searchParams.get(keys[0]) === keepVaultId) continue;
    for (const name of keys) url.searchParams.delete(name);
  }
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
}

export function readAutomationPlanLink(vaultId: string): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("automation-vault") === vaultId ? params.get("automation-plan") : null;
}

export function writeAutomationPlanLink(vaultId: string, planId: string | null): void {
  const url = new URL(window.location.href);
  if (planId) {
    url.searchParams.set("automation-plan", planId);
    url.searchParams.set("automation-vault", vaultId);
  } else {
    url.searchParams.delete("automation-plan");
    url.searchParams.delete("automation-vault");
  }
  window.history.replaceState(window.history.state, "", url);
}

/** 等离场与目标准入都通过再写地址，首次渲染与 Web 路由都从这里取得目标计划。 */
export function automationPlanEntry(vaultId: string, planId: string, active: () => boolean): ModuleEntryIntent {
  let delivered = false;
  const isCurrent = () => !delivered && active();
  return {
    isCurrent,
    beforeEnter() {
      if (!isCurrent()) return;
      delivered = true;
      writeAutomationPlanLink(vaultId, planId);
    },
  };
}

export function navigateToAutomationPlan(
  owner: EngineClient,
  planId: string,
  onNavigate: NonNullable<ModuleProps["onNavigate"]>,
): void {
  const { vaultId, connectionGeneration } = owner;
  const source = captureTransientIntentSource(owner, "automations");
  onNavigate(
    "automations",
    undefined,
    automationPlanEntry(
      vaultId,
      planId,
      () => owner.vaultId === vaultId && owner.connectionGeneration === connectionGeneration && source.canDeliver(),
    ),
  );
}

export const AUTOMATION_OCCURRENCE_NAVIGATION = "huhu:automation-occurrence-navigation";

export function readAutomationOccurrenceLink(vaultId: string): PlanOccurrenceLink | null {
  const params = new URLSearchParams(window.location.search);
  if (params.get("occurrence-vault") !== vaultId) return null;
  const link = PlanOccurrenceLinkSchema.safeParse({
    planId: params.get("occurrence-plan"),
    occurrenceId: params.get("occurrence-id"),
  });
  return link.success ? link.data : null;
}

export function writeAutomationOccurrenceLink(vaultId: string, link: PlanOccurrenceLink | null): void {
  const url = new URL(window.location.href);
  if (link) {
    url.searchParams.set("occurrence-vault", vaultId);
    url.searchParams.set("occurrence-plan", link.planId);
    url.searchParams.set("occurrence-id", link.occurrenceId);
  } else {
    url.searchParams.delete("occurrence-vault");
    url.searchParams.delete("occurrence-plan");
    url.searchParams.delete("occurrence-id");
  }
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event(AUTOMATION_OCCURRENCE_NAVIGATION));
}

type TransientAutomationSource = { planId: string; source: PlanSource };
let pendingSource:
  | {
      owner: EngineClient;
      plan: TransientAutomationSource;
      intent: ReturnType<typeof captureTransientIntentSource>;
    }
  | undefined;

export function requestAutomationSource(owner: EngineClient, plan: TransientAutomationSource): void {
  const intent = captureTransientIntentSource(owner, plan.source.plugin);
  if (intent.canDeliver()) pendingSource = { owner, plan, intent };
}

// This is not a URL link or a plan record. Discard only the instantaneous
// delivery to another renderer if its original source is definitively gone.
export function discardPendingAutomationSource(owner: EngineClient, plugin?: string) {
  if (pendingSource?.owner !== owner || (plugin !== undefined && pendingSource.plan.source.plugin !== plugin)) return;
  pendingSource = undefined;
}

export function takeAutomationSource(owner: EngineClient, plugin: string) {
  const pending = pendingSource;
  if (!pending) return undefined;
  if (!pending.intent.sameSource()) {
    pendingSource = undefined;
    return undefined;
  }
  if (pending.owner !== owner || pending.plan.source.plugin !== plugin || !pending.intent.canDeliver())
    return undefined;
  pendingSource = undefined;
  return pending.plan;
}
