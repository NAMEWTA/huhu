// @vitest-environment jsdom
import { ARCHIVE_ROOT, WEB_MODULE_ROUTES, formatWebLocation } from "@huhu/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { onOpenRequest, requestOpenPath, takeOpenRequest } from "../src/state/open-request.js";
import { createUiStore, registerModuleLeaveGuard, registerPageAdmission } from "../src/state/ui-store.js";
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

it.each([
  [ARCHIVE_ROOT + "/采购档案/工作室报销档案/", ARCHIVE_ROOT + "/采购档案/工作室报销档案/index.md"],
  [ARCHIVE_ROOT + "/采购档案/", "earlier.md"],
  ["archives/采购档案/工作室报销档案/", "earlier.md"],
])(
  "keeps a Ledger archive record request across parked Notes activation without inventing other folder files: %s",
  async (path, target) => {
    window.history.replaceState({}, "", "/notes/earlier.md");
    const ui = createUiStore({ activeModule: "notes" });
    const navigation = createBrowserNavigation(ui, window);
    const consumed = vi.fn(() => takeOpenRequest());
    const consume = onOpenRequest(consumed);
    const stop = navigation.start();
    try {
      await ui.getState().openModule("ledger");
      const ledger = window.location.pathname;
      // Ledger's available archive reference is the actual managed folder DTO, not its index file.
      requestOpenPath(path, true);
      expect(consumed).toHaveReturnedWith({ kind: "path", folder: true, path: path.slice(0, -1) });
      expect(takeOpenRequest()).toBeNull();
      expect(window.location.pathname).toBe(ledger);
      await ui.getState().openModule("notes");
      const restore = vi.fn();
      const off = navigation.listen("notes", restore);
      expect(restore).toHaveBeenCalledWith(target);
      expect(window.location.pathname).toBe(formatWebLocation({ module: "notes", target }));
      off();
    } finally {
      stop();
      consume();
    }
  },
);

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

it("failed deep-link restoration after real module departure leaves the actual module URL and future navigation usable", async () => {
  window.history.replaceState({}, "", "/home");
  const ui = createUiStore({ activeModule: "home" });
  const navigation = createBrowserNavigation(ui, window);
  const stop = navigation.start();
  await ui.getState().openModule("notes");
  navigation.push("notes", "故障目标.md");
  const notesUrl = window.location.pathname;
  const notesPosition = window.history.state.huhuPosition;
  await ui.getState().openModule("tasks");
  const cause = new Error("目标恢复失败");
  const restore = vi.fn(() => {
    throw cause;
  });
  const off = navigation.listen("notes", restore);
  const go = vi.spyOn(window.history, "go");
  try {
    window.history.replaceState({ huhuPosition: notesPosition }, "", notesUrl);
    window.dispatchEvent(new PopStateEvent("popstate"));
    await vi.waitFor(() => expect(window.location.pathname).toBe("/notes"));
    expect(ui.getState().activeModule).toBe("notes");
    expect(restore).toHaveBeenCalledExactlyOnceWith("故障目标.md");
    expect(go).not.toHaveBeenCalled();

    off();
    await ui.getState().openModule("tasks");
    expect(window.location.pathname).toBe("/tasks");
    await ui.getState().openModule("notes");
    navigation.push("notes", "后续真实目标.md");
    expect(window.location.pathname).toBe(formatWebLocation({ module: "notes", target: "后续真实目标.md" }));
  } finally {
    off();
    stop();
  }
});

it("a rejected admission before actual module departure restores the previous history entry and permits the next navigation", async () => {
  window.history.replaceState({ huhuPosition: 2 }, "", "/tasks/T2");
  const ui = createUiStore({ activeModule: "tasks" });
  const navigation = createBrowserNavigation(ui, window);
  const stop = navigation.start();
  const cause = new Error("结算失败");
  const off = registerPageAdmission(ui, () => Promise.reject(cause));
  const go = vi.spyOn(window.history, "go").mockImplementation(() => {});
  try {
    window.history.replaceState({ huhuPosition: 1 }, "", "/home");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await vi.waitFor(() => expect(go).toHaveBeenCalledExactlyOnceWith(1));
    expect(ui.getState().activeModule).toBe("tasks");

    window.history.replaceState({ huhuPosition: 2 }, "", "/tasks/T2");
    window.dispatchEvent(new PopStateEvent("popstate"));
    off();
    await ui.getState().openModule("notes");
    expect(window.location.pathname).toBe("/notes");
  } finally {
    off();
    stop();
  }
});

it("a late rejection of Back cannot roll back a newer genuinely admitted module", async () => {
  window.history.replaceState({ huhuPosition: 2 }, "", "/tasks/T2");
  const ui = createUiStore({ activeModule: "tasks" });
  const navigation = createBrowserNavigation(ui, window);
  const stop = navigation.start();
  let reject!: (cause: Error) => void;
  const previous = new Promise<boolean>((_, fail) => {
    reject = fail;
  });
  const admit = vi.fn((change: Parameters<Parameters<typeof registerPageAdmission>[1]>[0]) =>
    change.target === "home" ? previous : change.commit(),
  );
  const off = registerPageAdmission(ui, admit);
  const go = vi.spyOn(window.history, "go").mockImplementation(() => {});
  try {
    window.history.replaceState({ huhuPosition: 1 }, "", "/home");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(admit).toHaveBeenCalledOnce();
    expect(ui.getState().activeModule).toBe("tasks");

    expect(await ui.getState().openModule("settings")).toBe(true);
    expect(ui.getState().activeModule).toBe("settings");
    expect(window.location.pathname).toBe("/settings");
    reject(new Error("旧结算失败"));
    await Promise.resolve();
    await Promise.resolve();
    expect(window.location.pathname).toBe("/settings");
    expect(go).not.toHaveBeenCalled();
    await ui.getState().openModule("notes");
    expect(window.location.pathname).toBe("/notes");
  } finally {
    off();
    stop();
  }
});

it("a real section selection supersedes a waiting Back before its delayed admission commits", async () => {
  window.history.replaceState({ huhuPosition: 2 }, "", "/settings/appearance");
  const ui = createUiStore({ activeModule: "settings" });
  const navigation = createBrowserNavigation(ui, window);
  const stop = navigation.start();
  let finish!: () => void;
  let committed: boolean | undefined;
  const off = registerPageAdmission(
    ui,
    (change) =>
      new Promise<boolean>((resolve) => {
        finish = () => {
          committed = change.commit();
          resolve(committed);
        };
      }),
  );
  const go = vi.spyOn(window.history, "go").mockImplementation(() => {});
  try {
    window.history.replaceState({ huhuPosition: 1 }, "", "/home");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(finish).toBeTypeOf("function");
    ui.getState().setSection("settings", "shortcuts");
    expect(ui.getState().activeModule).toBe("settings");
    expect(window.location.pathname).toBe("/settings/shortcuts");
    finish();
    await vi.waitFor(() => expect(committed).toBe(false));
    expect(ui.getState().activeModule).toBe("settings");
    expect(ui.getState().sections.settings).toBe("shortcuts");
    expect(window.location.pathname).toBe("/settings/shortcuts");
    expect(go).not.toHaveBeenCalled();
  } finally {
    off();
    stop();
  }
});
