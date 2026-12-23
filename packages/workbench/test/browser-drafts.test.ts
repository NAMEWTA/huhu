// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import {
  browserDraftEntries,
  browserDraftStorage,
  clearBrowserDrafts,
  hasPreviousBrowserDrafts,
  switchBrowserDraftScope,
} from "../src/state/browser-drafts.js";
import { installBrowserDraftGuard, registerDirtyDoc } from "../src/state/flushers.js";

afterEach(() => {
  switchBrowserDraftScope(null);
  localStorage.clear();
  sessionStorage.clear();
});

function browser(sessionId: string, scope: string, vaultId = "vault") {
  return {
    baseUrl: location.origin,
    vaultId,
    host: { kind: "browser" as const, generation: "generation", sessionId, draftScopeId: scope },
  };
}

test("同一 Vault 和 Web Key 的草稿在重登后恢复，冻结中的旧编辑器不能写或删除", () => {
  const first = browser("session-1", "scope-a");
  switchBrowserDraftScope(first);
  const editor = browserDraftStorage(first, "notes/a.md")!;
  editor.write("first draft");
  switchBrowserDraftScope(null);
  expect(hasPreviousBrowserDrafts()).toBe(true);
  expect(editor.read()).toBeNull();
  editor.write("late");
  editor.remove();
  const next = browser("session-2", "scope-a");
  switchBrowserDraftScope(next);
  expect(browserDraftStorage(next, "notes/a.md")!.read()).toBe("first draft");
  editor.remove();
  expect(browserDraftEntries(next)).toEqual([{ resource: "notes/a.md", value: "first draft" }]);
});

test("其他 Vault 或 Key 不能读取原草稿，注销时清除仅作用于本次身份", () => {
  const first = browser("one", "scope-a");
  const other = browser("two", "scope-b");
  const differentVault = browser("three", "scope-a", "other-vault");
  switchBrowserDraftScope(first);
  browserDraftStorage(first, "a.md")!.write("private draft");
  for (const endpoint of [other, differentVault]) {
    switchBrowserDraftScope(endpoint);
    expect(browserDraftStorage(endpoint, "a.md")!.read()).toBeNull();
    expect(browserDraftEntries(first)).toEqual([]);
  }
  switchBrowserDraftScope(other);
  browserDraftStorage(other, "a.md")!.write("other draft");
  switchBrowserDraftScope(null);
  clearBrowserDrafts();
  expect(hasPreviousBrowserDrafts()).toBe(false);
  switchBrowserDraftScope(first);
  expect(browserDraftStorage(first, "a.md")!.read()).toBe("private draft");
});

test("换 Key 时只有本次确认可清除上一份本地草稿，损坏的 tab 记录不能扩大清除范围", () => {
  const first = browser("first", "a");
  const other = browser("second", "b");
  switchBrowserDraftScope(first);
  browserDraftStorage(first, "secret.md")!.write("first");
  const stale = switchBrowserDraftScope(other);
  expect(stale).toBeTypeOf("function");
  browserDraftStorage(other, "work.md")!.write("second");
  switchBrowserDraftScope(first);
  stale!();
  expect(browserDraftStorage(first, "secret.md")!.read()).toBe("first");
  switchBrowserDraftScope(other)!();
  expect(browserDraftStorage(other, "work.md")!.read()).toBe("second");
  switchBrowserDraftScope(first);
  expect(browserDraftStorage(first, "secret.md")!.read()).toBeNull();
  switchBrowserDraftScope(null);
  sessionStorage.setItem("huhu:previous-draft-scope", "huhu:web-draft:");
  clearBrowserDrafts();
  switchBrowserDraftScope(other);
  expect(browserDraftStorage(other, "work.md")!.read()).toBe("second");
});

test("本地离场先结算桥缓冲，有脏输入才提示，文件保存后移除守卫", () => {
  const cleanup = installBrowserDraftGuard();
  let dirty = false;
  let onChange: (() => void) | undefined;
  const checkpoint = vi.fn(() => {
    dirty = true;
  });
  const unregister = registerDirtyDoc({
    label: "a.md",
    drain: async () => undefined,
    isDirty: () => dirty,
    save: async () => true,
    keepDraft: async () => undefined,
    checkpoint,
    subscribe(next) {
      onChange = next;
      return () => {
        onChange = undefined;
      };
    },
  });
  const unload = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  try {
    expect(unload()).toBe(false);
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    document.body.append(editor);
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    expect(unload()).toBe(true);
    expect(checkpoint).toHaveBeenCalledTimes(1);
    dirty = false;
    onChange?.();
    expect(unload()).toBe(false);
    editor.remove();
  } finally {
    unregister();
    cleanup();
  }
});
