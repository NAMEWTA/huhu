// @vitest-environment jsdom
import { WEB_MODULE_ROUTES, formatWebLocation } from "@huhu/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { onOpenRequest, requestOpenPath, takeOpenRequest } from "../src/state/open-request.js";
import { createUiStore, registerModuleLeaveGuard } from "../src/state/ui-store.js";
import { createBrowserNavigation } from "../src/state/web-location.js";

afterEach(() => vi.restoreAllMocks());

it.each(WEB_MODULE_ROUTES)("opens and restores $module without duplicating history", async ({ module }) => {
  window.history.replaceState({}, "", "/home");
  const ui = createUiStore({ activeModule: "home" });
  const navigation = createBrowserNavigation(ui, window);
  const stop = navigation.start();
  const receive = vi.fn();
  const off = navigation.listen(module, receive);
  ui.getState().openModule(module);
  navigation.push(module, "中文/对象");
  const path = formatWebLocation({ module, target: "中文/对象" });
  expect(window.location.pathname).toBe(path);
  const push = vi.spyOn(window.history, "pushState");
  window.history.replaceState({ huhuPosition: 0 }, "", "/home");
  window.dispatchEvent(new PopStateEvent("popstate"));
  await Promise.resolve();
  expect(ui.getState().activeModule).toBe("home");
  window.history.replaceState({ huhuPosition: 1 }, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  await Promise.resolve();
  expect(receive).toHaveBeenLastCalledWith("中文/对象");
  expect(push).not.toHaveBeenCalled();
  off();
  stop();
});

it("restores the requested review after the parked Notes view consumes it before activation", async () => {
  window.history.replaceState({}, "", "/notes/earlier.md");
  const ui = createUiStore({ activeModule: "notes" });
  const navigation = createBrowserNavigation(ui, window);
  const consume = onOpenRequest(() => takeOpenRequest());
  const stop = navigation.start();
  try {
    await ui.getState().openModule("ledger");
    const ledger = window.location.pathname;
    const path = "财务/纸笔期间复盘.md";
    requestOpenPath(path, true);
    expect(takeOpenRequest()).toBeNull();
    expect(window.location.pathname).toBe(ledger);
    await ui.getState().openModule("notes");
    const restore = vi.fn();
    const off = navigation.listen("notes", restore);
    expect(restore).toHaveBeenCalledWith(path);
    expect(window.location.pathname).toBe(formatWebLocation({ module: "notes", target: path }));
    off();
  } finally {
    stop();
    consume();
  }
});

it("retains the task when its editor declines Back", async () => {
  window.history.replaceState({ huhuPosition: 2 }, "", "/tasks/T2");
  const ui = createUiStore({ activeModule: "tasks" });
  const navigation = createBrowserNavigation(ui, window);
  const stop = navigation.start();
  const off = registerModuleLeaveGuard(ui, "tasks", async () => false);
  const go = vi.spyOn(window.history, "go").mockImplementation(() => {});
  window.history.replaceState({ huhuPosition: 1 }, "", "/home");
  window.dispatchEvent(new PopStateEvent("popstate"));
  await vi.waitFor(() => expect(go).toHaveBeenCalledWith(1));
  expect(ui.getState().activeModule).toBe("tasks");
  off();
  stop();
});

it("restores a real Back and Forward across a Chinese note and a HomeCLI workspace", async () => {
  window.history.replaceState({}, "", "/notes");
  const ui = createUiStore({ activeModule: "notes" });
  const navigation = createBrowserNavigation(ui, window);
  const stop = navigation.start();
  const notes = vi.fn();
  const workspaces = vi.fn();
  const offNotes = navigation.listen("notes", notes);
  const offWorkspace = navigation.listen("homecli", workspaces);
  navigation.push("notes", "资料/计划.md");
  ui.getState().openModule("homecli");
  navigation.push("homecli", "workspace-a");
  const length = window.history.length;
  window.history.go(-2);
  await vi.waitFor(() => expect(notes).toHaveBeenLastCalledWith("资料/计划.md"));
  expect(ui.getState().activeModule).toBe("notes");
  window.history.go(2);
  await vi.waitFor(() => expect(workspaces).toHaveBeenLastCalledWith("workspace-a"));
  expect(ui.getState().activeModule).toBe("homecli");
  expect(window.history.length).toBe(length);
  offWorkspace();
  offNotes();
  stop();
});
