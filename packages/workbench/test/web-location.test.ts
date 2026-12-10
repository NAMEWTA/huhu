// @vitest-environment jsdom
import { WEB_MODULE_ROUTES, formatWebLocation } from "@huhu/contracts";
import { afterEach, expect, it, vi } from "vitest";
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
