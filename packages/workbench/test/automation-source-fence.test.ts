// @vitest-environment jsdom
import { expect, test } from "vitest";
import { EngineClient } from "../src/engine-client/client.js";
import {
  navigateToAutomationPlan,
  discardPendingAutomationSource,
  readAutomationOccurrenceLink,
  readAutomationPlanLink,
  clearDesktopAutomationLinks,
  requestAutomationSource,
  takeAutomationSource,
  writeAutomationOccurrenceLink,
  writeAutomationPlanLink,
} from "../src/state/automation-navigation.js";
import { bindOpenRequestSource, discardPendingOpenRequests } from "../src/state/open-request.js";

import { createUiStore, registerModuleLeaveGuard } from "../src/state/ui-store.js";
import type { ModuleEntryIntent } from "../src/contributions.js";

const vaultId = "fixture-vault";
const first = () =>
  new EngineClient({
    baseUrl: "http://localhost:4702",
    vaultId,
    host: { kind: "desktop", token: "first-fixture" },
  });
const second = () =>
  new EngineClient({
    baseUrl: "http://localhost:4702",
    vaultId,
    host: { kind: "desktop", token: "second-fixture" },
  });
const plan = { planId: "fixture-plan", source: { plugin: "notes", object: { kind: "wiki", id: "fixture-wiki" } } };

test("计划入口只在离场和准入通过后写入一次，撤权会作废在途目标", async () => {
  const previous = location.href;
  const state = window.history.state;
  const owner = first();
  const stop = bindOpenRequestSource(owner, (plugin) => plugin === "automations");
  const ui = createUiStore({ activeModule: "home", openTabs: ["home"] });
  const reads: (string | null)[] = [];
  const unsubscribe = ui.subscribe(() => reads.push(readAutomationPlanLink(vaultId)));
  const open = (planId: string) => {
    let request: ModuleEntryIntent | undefined;
    navigateToAutomationPlan(owner, planId, (target, section, entry) => {
      expect([target, section]).toEqual(["automations", undefined]);
      request = entry;
    });
    expect(request).toBeDefined();
    return request!;
  };
  try {
    window.history.replaceState({ saved: 1 }, "", "/?q=kept#note");
    const original = location.href;
    const deny = registerModuleLeaveGuard(ui, "home", () => false);
    expect(await ui.getState().openModule("automations", open("refused"))).toBe(false);
    deny();
    expect(location.href).toBe(original);
    let allow!: (allowed: boolean) => void;
    const release = registerModuleLeaveGuard(ui, "home", () => new Promise<boolean>((resolve) => (allow = resolve)));
    const pending = ui.getState().openModule("automations", open("cancelled"));
    expect(location.href).toBe(original);
    discardPendingOpenRequests(owner, "automations");
    allow(true);
    expect(await pending).toBe(false);
    release();
    expect(reads).toEqual([]);
    expect(location.href).toBe(original);
    const entry = open("selected");
    expect(await ui.getState().openModule("automations", entry)).toBe(true);
    expect(reads).toEqual(["selected"]);
    expect(new URL(location.href).searchParams.get("q")).toBe("kept");
    expect(location.hash).toBe("#note");
    expect(window.history.state).toEqual({ saved: 1 });
    writeAutomationPlanLink(vaultId, "subsequent");
    expect(ui.getState().openModule("automations", entry)).toBe(false);
    entry.beforeEnter();
    expect(readAutomationPlanLink(vaultId)).toBe("subsequent");
  } finally {
    stop();
    unsubscribe();
    window.history.replaceState(state, "", previous);
  }
});

test("instant automation source belongs to the exact client, not a shared vault id", () => {
  const a = first();
  const b = second();
  const stopA = bindOpenRequestSource(a, () => true);
  requestAutomationSource(a, plan);
  expect(takeAutomationSource(b, "notes")).toBeUndefined();
  expect(takeAutomationSource(a, "notes")).toEqual(plan);
  requestAutomationSource(a, plan);
  const stopB = bindOpenRequestSource(b, () => true);
  try {
    stopA();
    expect(takeAutomationSource(b, "notes")).toBeUndefined();
    requestAutomationSource(b, plan);
    // Delayed producer/cleanup from the former client cannot overwrite the new source.
    requestAutomationSource(a, { ...plan, planId: "old-plan" });
    discardPendingAutomationSource(a);
    expect(takeAutomationSource(b, "notes")).toEqual(plan);
    expect(takeAutomationSource(b, "notes")).toBeUndefined();
  } finally {
    stopB();
  }
});

test("temporary reconnect visibility does not discard, policy and precise plugin fences do", () => {
  const owner = first();
  let visible = true;
  const stop = bindOpenRequestSource(owner, () => visible);
  try {
    requestAutomationSource(owner, plan);
    visible = false;
    expect(takeAutomationSource(owner, "notes")).toBeUndefined();
    visible = true;
    expect(takeAutomationSource(owner, "notes")).toEqual(plan);

    requestAutomationSource(owner, plan);
    discardPendingOpenRequests(owner, "mail");
    expect(takeAutomationSource(owner, "notes")).toEqual(plan);

    requestAutomationSource(owner, plan);
    discardPendingOpenRequests(owner, "notes");
    expect(takeAutomationSource(owner, "notes")).toBeUndefined();
    requestAutomationSource(owner, plan);
    discardPendingOpenRequests(owner);
    expect(takeAutomationSource(owner, "notes")).toBeUndefined();

    requestAutomationSource(owner, plan);
    expect(takeAutomationSource(owner, "mail")).toBeUndefined();
    expect(takeAutomationSource(owner, "notes")).toEqual(plan);
  } finally {
    stop();
  }
});

test("desktop keeps the current vault link on startup and retires only automation keys on confirmed departure", () => {
  const original = location.href;
  const state = history.state;
  try {
    history.replaceState({ marker: 42 }, "", "?other=keep#view");
    writeAutomationPlanLink(vaultId, plan.planId);
    writeAutomationOccurrenceLink("another", { planId: plan.planId, occurrenceId: "other-occurrence" });
    clearDesktopAutomationLinks(vaultId);
    expect(readAutomationPlanLink(vaultId)).toBe(plan.planId);
    expect(readAutomationOccurrenceLink("another")).toBeNull();
    clearDesktopAutomationLinks();
    expect(location.search).toBe("?other=keep");
    expect(location.hash).toBe("#view");
    expect(history.state).toEqual({ marker: 42 });
  } finally {
    history.replaceState(state, "", original);
  }
});

test("discarding an instantaneous source never edits durable automation URL links", () => {
  const owner = first();
  const stop = bindOpenRequestSource(owner, () => true);
  const original = location.href;
  const occurrence = { planId: plan.planId, occurrenceId: "fixture-occurrence" };
  try {
    writeAutomationPlanLink(vaultId, plan.planId);
    writeAutomationOccurrenceLink(vaultId, occurrence);
    const url = location.href;
    requestAutomationSource(owner, plan);
    discardPendingAutomationSource(owner, "mail");
    expect(takeAutomationSource(owner, "notes")).toEqual(plan);
    requestAutomationSource(owner, plan);
    discardPendingAutomationSource(owner, "notes");
    expect(takeAutomationSource(owner, "notes")).toBeUndefined();
    expect(location.href).toBe(url);
    expect(readAutomationPlanLink(vaultId)).toBe(plan.planId);
    expect(readAutomationPlanLink("different-vault")).toBeNull();
    expect(readAutomationOccurrenceLink("different-vault")).toBeNull();
    expect(location.href).toBe(url);
    expect(readAutomationOccurrenceLink(vaultId)).toEqual(occurrence);
  } finally {
    stop();
    history.replaceState(history.state, "", original);
  }
});
