// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import {
  browserDraftEntries,
  sealBrowserDrafts,
  browserDraftStorage,
  preparePreviousDraftClear,
  hasPreviousBrowserDrafts,
  switchBrowserDraftScope,
} from "../src/state/browser-drafts.js";
import { installBrowserDraftGuard, registerDirtyDoc } from "../src/state/flushers.js";

test("封存只清除原有不可变版本，跨页同值后写、新键及已变化的原件不受影响", () => {
  const owner = browser("one", "scope");
  switchBrowserDraftScope(owner);
  for (const key of ["one", "two", "three"]) browserDraftStorage(owner, key)!.write(key);
  const sealed = sealBrowserDrafts(owner);
  const key = Object.keys(localStorage).find((k) => localStorage.getItem(k) === "two")!;
  switchBrowserDraftScope(null);
  localStorage.setItem(key, "changed");
  const another = key.replace("two:", "one:").replace(/:[^:]+$/, ":0123456789abcdef0123456789abcdef");
  localStorage.setItem(another, "one");
  localStorage.setItem(another.replace("one:", "four:"), "four");
  sealed.clearUnchanged();
  sealed.clearUnchanged();
  expect(Object.values(localStorage).sort()).toEqual(["changed", "four", "one"]);
  expect(sealed.entries.map((e) => e.value).sort()).toEqual(["one", "three", "two"]);
});
test("重登即使复用逻辑空间，旧退出封存失去删除权限", () => {
  const first = browser("one", "scope");
  switchBrowserDraftScope(first);
  browserDraftStorage(first, "a")!.write("first");
  const sealed = sealBrowserDrafts(first);
  const next = browser("two", "scope");
  switchBrowserDraftScope(next);
  expect(() => sealed.clearUnchanged()).toThrow();
  expect(browserDraftStorage(next, "a")!.read()).toBe("first");
});

test.each(["missing", "replaced", "switch"])("核验后封存前必要物理版本 %s，有其他稿也不能部分成功", (mode) => {
  const owner = browser("one", "scope");
  switchBrowserDraftScope(owner);
  const target = browserDraftStorage(owner, "a")!;
  target.write("A1");
  browserDraftStorage(owner, "other")!.write("other");
  const key = Object.keys(localStorage).find((k) => localStorage.getItem(k) === "A1")!;
  const capture = () =>
    sealBrowserDrafts(owner, (record) => {
      expect(target.read(record)).toBe("A1");
      if (mode === "missing") localStorage.removeItem(key);
      if (mode === "replaced") localStorage.setItem(key, "tampered");
      if (mode === "switch") switchBrowserDraftScope(browser("next", "scope"));
      return true;
    });
  expect(capture).toThrow();
  expect(Object.values(localStorage)).toContain("other");
});
test("登录时无法枚举，不能把未知范围当作空快照或接管别页版本", () => {
  const owner = browser("one", "scope");
  localStorage.setItem("unrelated", "other");
  const unavailable = vi.spyOn(Storage.prototype, "key").mockImplementation(() => {
    throw Error("denied");
  });
  try {
    switchBrowserDraftScope(owner);
  } finally {
    unavailable.mockRestore();
  }
  expect(() => sealBrowserDrafts(owner)).toThrow();
  expect(() => browserDraftStorage(owner, "a")!.write("A")).toThrow();
  expect(Object.values(localStorage)).toEqual(["other"]);
  switchBrowserDraftScope(owner);
  expect(sealBrowserDrafts(owner).entries).toEqual([]);
});
test.each(["endpoint", "generation", "freeze"])("退出复查枚举期间 %s 变化，原授权不能恢复或为新页放行", (mode) => {
  const owner = browser("one", "scope");
  localStorage.setItem("unrelated", "other");
  const key = vi.spyOn(Storage.prototype, "key");
  const denied = () => {
    throw Error("unavailable");
  };
  key.mockImplementationOnce(denied);
  switchBrowserDraftScope(owner);
  const next = mode === "generation" ? owner : browser("two", "scope");
  const checkpoint = vi.fn(() => true);
  try {
    key.mockImplementationOnce(() => {
      key.mockImplementationOnce(denied);
      switchBrowserDraftScope(mode === "freeze" ? null : next);
      return "unrelated";
    });
    expect(() => sealBrowserDrafts(owner, checkpoint)).toThrow();
    expect(checkpoint).not.toHaveBeenCalled();
    expect(() => sealBrowserDrafts(next)).toThrow();
    expect(localStorage.getItem("unrelated")).toBe("other");
  } finally {
    key.mockRestore();
  }
});
test.each(["missing", "duplicate", "changed", "malformed"])(
  "恢复枚举时 %s 不能证明范围为空，禁止跳过检查点",
  (mode) => {
    const owner = browser("one", "scope");
    localStorage.setItem("unrelated", "other");
    localStorage.setItem("unrelated-2", "other");
    const key = vi.spyOn(Storage.prototype, "key").mockImplementationOnce(() => {
      throw Error("unavailable");
    });
    switchBrowserDraftScope(owner);
    const checkpoint = vi.fn(() => true);
    try {
      if (mode === "missing") key.mockReturnValueOnce(null);
      if (mode === "duplicate") key.mockReturnValueOnce("unrelated").mockReturnValueOnce("unrelated");
      if (mode === "changed")
        key.mockImplementationOnce(() => {
          localStorage.setItem("later", "other");
          return "unrelated";
        });
      if (mode === "malformed") localStorage.setItem('huhu:web-draft:["vault","scope"]:bad', "unknown");
      expect(() => sealBrowserDrafts(owner, checkpoint)).toThrow();
      expect(checkpoint).not.toHaveBeenCalled();
      expect(() => sealBrowserDrafts(owner)).toThrow();
    } finally {
      key.mockRestore();
    }
  },
);
test("重试证明空集后仍须检查点成功，随后不接管他页后写", () => {
  const owner = browser("one", "scope");
  localStorage.setItem("unrelated", "other");
  const key = vi.spyOn(Storage.prototype, "key").mockImplementationOnce(() => {
    throw Error("unavailable");
  });
  switchBrowserDraftScope(owner);
  key.mockRestore();
  const slot = browserDraftStorage(owner, "a")!;
  const failed = vi.fn(() => false);
  expect(() => sealBrowserDrafts(owner, failed)).toThrow();
  expect(failed).toHaveBeenCalledOnce();
  const later = 'huhu:web-draft:["vault","scope"]:a:' + "a".repeat(32);
  localStorage.setItem(later, "B2");
  const sealed = sealBrowserDrafts(owner, (record) => {
    slot.write("A1");
    return slot.read(record) === "A1";
  });
  expect(sealed.entries).toEqual([{ resource: "a", value: "A1" }]);
  sealed.clearUnchanged();
  expect(localStorage.getItem(later)).toBe("B2");
});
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
  preparePreviousDraftClear()();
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
  preparePreviousDraftClear()();
  switchBrowserDraftScope(other);
  expect(browserDraftStorage(other, "work.md")!.read()).toBe("second");
});

test("上一会话清除只认打开确认框时的物理版本，不清同范围后写或下一次登录", () => {
  const owner = browser("one", "scope");
  switchBrowserDraftScope(owner);
  browserDraftStorage(owner, "a")!.write("value");
  switchBrowserDraftScope(null);
  const discard = preparePreviousDraftClear();
  const key = localStorage.key(0)!;
  const later = key.slice(0, key.lastIndexOf(":") + 1) + "b".repeat(32);
  localStorage.setItem(later, "value");
  discard();
  expect(localStorage.getItem(key)).toBeNull();
  expect(localStorage.getItem(later)).toBe("value");
  const stale = preparePreviousDraftClear();
  switchBrowserDraftScope(browser("two", "scope"));
  switchBrowserDraftScope(null);
  stale();
  expect(localStorage.getItem(later)).toBe("value");
});

test("本地离场先结算桥缓冲，有脏输入才提示，文件保存后移除守卫", () => {
  const cleanup = installBrowserDraftGuard();
  let dirty = false;
  let onChange: (() => void) | undefined;
  const checkpoint = vi.fn(() => {
    dirty = true;
  });
  const unregister = registerDirtyDoc({
    revision: () => 1,
    saveRevision: async () => false,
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
