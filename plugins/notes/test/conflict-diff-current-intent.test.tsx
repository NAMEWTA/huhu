// @vitest-environment jsdom
import "./editor-range-geometry.js";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DocumentSession, type SessionEngine } from "../src/ui/documents/DocumentSession.js";
import { TextFileView } from "../src/ui/viewers/TextFileView.js";

const h = vi.hoisted(() => ({ session: null as DocumentSession | null }));
vi.mock("@huhu/workbench", async (original) => {
  const actual = await original<typeof import("@huhu/workbench")>();
  return {
    ...actual,
    host: () => undefined,
    useWorkbenchTimeZone: () => ({ zone: "UTC" }),
    useCapability: (name: string) => ({
      data:
        name === "vault.info"
          ? { readOnly: false }
          : name === "notes.textEncoding"
            ? { state: "ok", encodings: [], version: "v1" }
            : { editor: { autosave: false } },
    }),
  };
});
vi.mock("../src/ui/documents/useDocumentSession.js", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useNoteWriteAccess: () => ({ notice: "" }),
    useDocumentSession() {
      const session = h.session;
      if (!session) throw new Error("synthetic session missing");
      return { session, snap: useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot) };
    },
  };
});
vi.mock("../src/ui/viewers/FileChrome.js", () => ({
  FileToolbar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const path = "synthetic-conflict.txt";
type File = { path: string; text: string; version: string };
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
const cleanupSessions = new Set<DocumentSession>();
let restoreDialog: () => void;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const names = ["showModal", "close"] as const;
  const originals = names.map((name) => Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name));
  for (const name of names) {
    Object.defineProperty(HTMLDialogElement.prototype, name, {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = name === "showModal";
      },
    });
  }
  restoreDialog = () => {
    names.forEach((name, index) => {
      const original = originals[index];
      if (original) Object.defineProperty(HTMLDialogElement.prototype, name, original);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
    });
  };
});
afterEach(() => {
  cleanup();
  for (const session of cleanupSessions) session.releaseResources();
  cleanupSessions.clear();
  h.session = null;
  restoreDialog();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function conflictFixture(epoch = 1, prefix = "") {
  let file: File = { path, text: prefix + "确认基线", version: "v1" };
  const nextReads: Array<ReturnType<typeof deferred<File>>> = [];
  const calls: Array<{ capability: string; write: boolean | undefined }> = [];
  const engine: SessionEngine = {
    async call<T>(capability: string, input: unknown, opts?: { write?: boolean; signal?: AbortSignal }): Promise<T> {
      calls.push({ capability, write: opts?.write });
      if ((input as { path?: string }).path !== path) throw new Error("unexpected synthetic path");
      if (opts?.write) throw new Error("unexpected persistent write from a comparison");
      if (capability === "notes.read") {
        const pending = nextReads.shift();
        // This receipt may arrive late even if its caller has since retired.
        return (pending ? await pending.promise : file) as T;
      }
      if (capability === "notes.draft.get") return null as T;
      throw new Error("unexpected fixture capability: " + capability);
    },
  };
  const session = new DocumentSession({
    id: { vaultId: "synthetic-vault", path, epoch },
    engine,
    autosave: () => false,
    pollMs: 0,
  });
  cleanupSessions.add(session);
  await session.load();
  session.setText(prefix + "本地未保存编辑", "plain");
  file = { path, text: prefix + "磁盘第二版", version: "v2" };
  session.notifyExternalChange();
  await waitFor(() => expect(session.getSnapshot().state).toBe("conflict"));
  expect(session.getPersistedText()).toBe(prefix + "确认基线");
  return {
    session,
    calls,
    queueRead() {
      const gate = deferred<File>();
      nextReads.push(gate);
      return gate;
    },
    external(text: string, version: string) {
      file = { path, text, version };
    },
    assertReadOnly() {
      expect(
        calls.every(({ capability, write }) => !write && ["notes.read", "notes.draft.get"].includes(capability)),
      ).toBe(true);
    },
  };
}
const show = (session: DocumentSession) => {
  h.session = session;
  return render(<TextFileView path={path} language="text" />);
};
const view = () => fireEvent.click(screen.getByTestId("note-view-diff"));
const openDialog = () => screen.queryByTestId("note-diff-dialog")?.hasAttribute("open") === true;
const disk = (text: string, version: string): File => ({ path, text, version });

test("真实纯文本冲突的普通查看仍并排呈现当前磁盘与本地稿，不改变版本或写入", async () => {
  const f = await conflictFixture();
  show(f.session);
  const pending = f.queueRead();
  view();
  await act(async () => pending.resolve(disk("磁盘第二版", "v2")));
  await waitFor(() => expect(openDialog()).toBe(true));
  const dialog = screen.getByTestId("note-diff-dialog");
  await waitFor(() => expect(dialog.textContent).toContain("磁盘第二版"));
  expect(dialog.textContent).toContain("本地未保存编辑");
  expect(f.session.getSnapshot()).toMatchObject({ state: "conflict", baseVersion: "v1", text: "本地未保存编辑" });
  fireEvent.click(dialog.querySelector<HTMLButtonElement>('button[aria-label="关闭"]')!);
  await waitFor(() => expect(openDialog()).toBe(false));
  f.assertReadOnly();
});

test("普通两次查看中后点的磁盘读先完成，较早响应不能覆盖已显示比较", async () => {
  const f = await conflictFixture();
  show(f.session);
  const first = f.queueRead();
  const second = f.queueRead();
  view();
  f.external("最新明确读取版本", "v3");
  view();
  await act(async () => second.resolve(disk("最新明确读取版本", "v3")));
  await waitFor(() => expect(screen.getByTestId("note-diff-dialog").textContent).toContain("最新明确读取版本"));
  await act(async () => first.resolve(disk("先前迟到磁盘版本", "v2")));
  expect(screen.getByTestId("note-diff-dialog").textContent).toContain("最新明确读取版本");
  expect(screen.getByTestId("note-diff-dialog").textContent).not.toContain("先前迟到磁盘版本");
  expect(f.session.getSnapshot().text).toBe("本地未保存编辑");
  f.assertReadOnly();
});

test("原差异读取仍在途时用户保留本地稿接纳新版基线，旧响应不得重开差异窗", async () => {
  const f = await conflictFixture();
  show(f.session);
  const old = f.queueRead();
  view();
  f.external("用户已接纳的磁盘第三版", "v3");
  fireEvent.click(screen.getByTestId("note-keep-mine"));
  await waitFor(() =>
    expect(f.session.getSnapshot()).toMatchObject({ state: "dirty", baseVersion: "v3", text: "本地未保存编辑" }),
  );
  expect(f.session.getPersistedText()).toBe("用户已接纳的磁盘第三版");
  await act(async () => old.resolve(disk("先前冲突版本", "v2")));
  expect(openDialog()).toBe(false);
  expect(f.session.getSnapshot()).toMatchObject({ state: "dirty", baseVersion: "v3", text: "本地未保存编辑" });
  f.assertReadOnly();
});

test("当前磁盘读取失败仍显示原错误，已被较新查看替代的迟到失败无权修改当前错误", async () => {
  const f = await conflictFixture();
  show(f.session);
  const failed = f.queueRead();
  view();
  await act(async () => failed.reject(new Error("合成当前磁盘读取失败")));
  expect(f.session.getSnapshot().flushError).toBe("Error: 合成当前磁盘读取失败");
  const stale = f.queueRead();
  const fresh = f.queueRead();
  view();
  f.external("实际重新读取磁盘", "v3");
  view();
  await act(async () => fresh.resolve(disk("实际重新读取磁盘", "v3")));
  await waitFor(() => expect(openDialog()).toBe(true));
  await act(async () => stale.reject(new Error("已过期磁盘读取失败")));
  expect(f.session.getSnapshot().flushError).toBe("Error: 合成当前磁盘读取失败");
  expect(screen.getByTestId("note-diff-dialog").textContent).toContain("实际重新读取磁盘");
  f.assertReadOnly();
});

test("同一Vault同一路径的旧查看已经卸载，另一窗口保留的旧读取完成不影响重新打开的查看器", async () => {
  const former = await conflictFixture(1, "旧窗口");
  const oldView = show(former.session);
  const pending = former.queueRead();
  view();
  oldView.unmount();
  // The former session remains a live independent window until final cleanup.
  const current = await conflictFixture(2, "当前窗口");
  show(current.session);
  await act(async () => pending.resolve(disk("旧窗口迟到的磁盘正文", "v2")));
  expect(openDialog()).toBe(false);
  const latest = current.queueRead();
  view();
  await act(async () => latest.resolve(disk("当前窗口磁盘第二版", "v2")));
  await waitFor(() => expect(openDialog()).toBe(true));
  expect(screen.getByTestId("note-diff-dialog").textContent).toContain("当前窗口本地未保存编辑");
  expect(screen.getByTestId("note-diff-dialog").textContent).not.toContain("旧窗口迟到的磁盘正文");
  former.assertReadOnly();
  current.assertReadOnly();
});
