// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FileEntry, FileSession } from "../src/shared/files.js";
import { FileBatchProvider, useFileBatch } from "../src/ui/FileBatch.js";
import { FileTable } from "../src/ui/FileTable.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const call = vi.fn(
  async (_capability?: string, _input?: { localFileSessionId: string }, _options?: { write: boolean }) => ({}),
);
const engine = { call, connectionGeneration: 1, vaultId: "synthetic-vault" };
vi.mock("@huhu/workbench", () => ({
  useWorkbenchTimeZone: () => ({ zone: "Asia/Taipei" }),
  useEngine: () => engine,
}));

const session: FileSession = {
  fileSessionId: "file-session",
  connectionId: "connection",
  hostId: "host",
  name: "SSH fixture",
  host: "localhost",
  user: "fixture",
  port: 22,
  state: "ready",
};
const entries: FileEntry[] = [
  { name: "folder", type: "dir", size: 0, mtime: 0, mode: "755" },
  { name: "note.txt", type: "file", size: 6, mtime: 0, mode: "644" },
];

function Pane({ side, directory }: { side: "local" | "remote"; directory?: string }) {
  const { controls, selection, drop } = useFileBatch(
    side,
    directory ?? (side === "local" ? "/local" : "/remote"),
    entries,
    false,
  );
  return (
    <section {...drop}>
      {controls}
      <FileTable caption={side} entries={entries} onOpen={() => {}} selection={selection} />
    </section>
  );
}

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
const hit = vi.fn<() => Element | null>();

const renderProviders = (first = session, localDirectory = "/local") =>
  act(() =>
    root.render(
      <>
        <FileBatchProvider session={first}>
          <Pane side="local" directory={localDirectory} />
          <Pane side="remote" />
        </FileBatchProvider>
        <FileBatchProvider session={{ ...session, fileSessionId: "other-session" }}>
          <Pane side="local" />
          <Pane side="remote" />
        </FileBatchProvider>
      </>,
    ),
  );
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  call.mockClear();
  hit.mockReset();
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: hit });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await renderProviders();
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
});

function dragFixture(name?: string) {
  const remote = container.querySelector<HTMLElement>('[data-file-batch-side="remote"]')!;
  const [target, otherSession] = container.querySelectorAll<HTMLElement>('[data-file-batch-side="local"]');
  const row = name ? remote.querySelector<HTMLElement>(`[data-file-row-name="${name}"]`)! : remote;
  const handle = row.querySelector<HTMLElement>('[data-testid="ssh-file-drag-handle"]')!;
  let capture: number | undefined;
  Object.assign(handle, {
    setPointerCapture: (id: number) => {
      capture = id;
    },
    hasPointerCapture: (id: number) => capture === id,
    releasePointerCapture: () => {
      capture = undefined;
    },
  });
  const pointer = (type: string, clientX: number) =>
    act(async () => {
      handle.dispatchEvent(
        new PointerEvent(type, { bubbles: true, isPrimary: true, button: 0, pointerId: 1, clientX }),
      );
    });
  return { remote, target: target!, otherSession: otherSession!, pointer, captured: () => capture };
}

test("captured release in the opposite pane submits the selected files once", async () => {
  const { remote, target, pointer } = dragFixture();
  await act(() => remote.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!.click());
  hit.mockReturnValue(target.querySelector("caption"));
  await pointer("pointerdown", 10);
  await pointer("pointermove", 11);
  expect(target.dataset.fileBatchOver).toBe("false");
  await pointer("pointermove", 30);
  expect(target.dataset.fileBatchOver).toBe("true");
  expect(call).not.toHaveBeenCalled();
  await pointer("pointerup", 30);
  await pointer("pointerup", 30);
  expect(target.dataset.fileBatchOver).toBe("false");
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "ssh.transfers.startBatch",
    {
      source: { kind: "remote", fileSessionId: session.fileSessionId, path: "/remote" },
      target: { kind: "local", path: "/local" },
      names: ["folder", "note.txt"],
      localFileSessionId: session.fileSessionId,
    },
    { write: true },
  );
});

test("release in another session and lost capture both cancel without submitting", async () => {
  const { target, otherSession, pointer } = dragFixture();
  hit.mockReturnValue(otherSession);
  await pointer("pointerdown", 10);
  await pointer("pointermove", 30);
  expect(target.dataset.fileBatchOver).toBe("false");
  await pointer("pointerup", 30);

  hit.mockReturnValue(target);
  await pointer("pointerdown", 10);
  await pointer("pointermove", 30);
  expect(target.dataset.fileBatchOver).toBe("true");
  await pointer("lostpointercapture", 30);
  expect(target.dataset.fileBatchOver).toBe("false");
  await pointer("pointerup", 30);
  expect(call).not.toHaveBeenCalled();
});

test("system file drop shows the path prompt and the selection button still submits", async () => {
  const { remote, target } = dragFixture();
  const drop = new MouseEvent("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(drop, "dataTransfer", { value: { types: ["Files"] } });
  await act(() => {
    target.dispatchEvent(drop);
  });
  expect(drop.defaultPrevented).toBe(true);
  expect(container.querySelector('[role="alert"]')?.textContent).toContain("请先选择本机目录");
  expect(call).not.toHaveBeenCalled();

  await act(() => remote.querySelector<HTMLInputElement>('input[aria-label="选择 note.txt"]')!.click());
  const download = [...remote.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent === "下载所选项目",
  );
  expect(download?.disabled).toBe(false);
  await act(async () => {
    download!.click();
  });
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "ssh.transfers.startBatch",
    expect.objectContaining({ names: ["note.txt"] }),
    { write: true },
  );
});

const download = (remote: HTMLElement) =>
  [...remote.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "下载所选项目")!;
const selected = (remote: HTMLElement) => remote.querySelector<HTMLInputElement>('input[aria-label="选择 note.txt"]')!;
test.each([
  { fileSessionId: "new-files", connectionId: "new-connection", hostId: "new-host" },
  { fileSessionId: session.fileSessionId, connectionId: "reconnected", hostId: session.hostId },
])("A20 文件会话代际更换同目录时撤销旧拖拽和勾选，不卸载双栏或把旧选择提交 ($connectionId)", async (change) => {
  const { remote, target, pointer, captured } = dragFixture();
  await act(() => selected(remote).click());
  expect(selected(remote).checked).toBe(true);
  // A harmless render for the same owner preserves interest.
  await renderProviders({ ...session });
  expect(selected(remote).checked).toBe(true);
  hit.mockReturnValue(target);
  await pointer("pointerdown", 10);
  await pointer("pointermove", 30);
  expect(target.dataset.fileBatchOver).toBe("true");
  expect(captured()).toBe(1);
  const next = { ...session, ...change };
  await renderProviders(next);
  expect(container.querySelector('[data-file-batch-side="remote"]')).toBe(remote);
  expect(container.querySelector('[data-file-batch-side="local"]')).toBe(target);
  expect(selected(remote).checked).toBe(false);
  expect(captured()).toBeUndefined();
  expect(target.dataset.fileBatchOver).toBe("false");
  expect(download(remote).disabled).toBe(true);
  await pointer("pointerup", 30);
  expect(call).not.toHaveBeenCalled();
  await act(() => selected(remote).click());
  await act(async () => download(remote).click());
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "ssh.transfers.startBatch",
    {
      source: { kind: "remote", fileSessionId: next.fileSessionId, path: "/remote" },
      target: { kind: "local", path: "/local" },
      names: ["note.txt"],
      localFileSessionId: next.fileSessionId,
    },
    { write: true },
  );
});

test("A20 已发旧会话的传输返回时不清新会话的忙碌或提示，真实新操作独立", async () => {
  const { remote } = dragFixture();
  let doneOld!: (v: Record<string, never>) => void, doneNew!: (v: Record<string, never>) => void;
  const oldResult = new Promise<Record<string, never>>((resolve) => {
    doneOld = resolve;
  });
  const newResult = new Promise<Record<string, never>>((resolve) => {
    doneNew = resolve;
  });
  call.mockImplementationOnce(() => oldResult);
  await act(() => selected(remote).click());
  await act(() => download(remote).click());
  expect(download(remote).disabled).toBe(true);
  const next = { ...session, fileSessionId: "new-files", connectionId: "new-connection" };
  await renderProviders(next);
  expect(remote.isConnected).toBe(true);
  expect(selected(remote).checked).toBe(false);
  await act(() => selected(remote).click());
  expect(download(remote).disabled).toBe(false);
  call.mockImplementationOnce(() => newResult);
  await act(() => download(remote).click());
  expect(download(remote).disabled).toBe(true);
  await act(async () => doneOld({}));
  expect(download(remote).disabled).toBe(true);
  expect(container.textContent).not.toContain("已加入传输中心");
  await act(async () => doneNew({}));
  expect(download(remote).disabled).toBe(false);
  expect(container.textContent).toContain("已加入传输中心");
  expect(call.mock.calls.map(([, input]) => input?.localFileSessionId)).toEqual([
    session.fileSessionId,
    next.fileSessionId,
  ]);
});

test("A20 大目录未选中不建立全名称索引，实际勾选按原顺序且无重复的整表扫描", async () => {
  let reads = 0;
  const many: FileEntry[] = Array.from({ length: 5000 }, (_, i) => {
    const name = "item-" + i;
    return {
      get name() {
        reads++;
        return name;
      },
      type: i === 0 ? "link" : i === 1 ? "other" : "file",
      size: 1,
      mtime: 0,
      mode: "644",
    };
  });
  const chosen = ["item-4999", "missing", "item-0", "item-1", "item-2500"];
  function Membership({ tick }: { tick: number }) {
    const { selection } = useFileBatch("remote", "/remote", many, false);
    return (
      <section>
        <span>{tick}</span>
        <button onClick={() => selection?.setAll(chosen)}>真实整组选取</button>
        <output>{selection?.names.join("|")}</output>
      </section>
    );
  }
  const render = (tick: number) =>
    act(() =>
      root.render(
        <FileBatchProvider session={session}>
          <Pane side="local" />
          <Membership tick={tick} />
        </FileBatchProvider>,
      ),
    );
  await render(0);
  expect(reads).toBe(0);
  await render(1);
  expect(reads).toBe(0);
  const pick = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent === "真实整组选取",
  )!;
  await act(() => pick.click());
  expect(container.querySelector("output")?.textContent).toBe("item-4999|item-2500");
  expect(reads).toBe(4998);
  await render(2);
  expect(reads).toBe(4998);
  expect(container.querySelector("output")?.textContent).toBe("item-4999|item-2500");
});

test("A20 同一文件会话拖放期间普通切换目标目录时撤销旧拖拽，新真实拖放使用新目录", async () => {
  const { remote, target, pointer, captured } = dragFixture("note.txt");
  await act(() => selected(remote).click());
  hit.mockReturnValue(target);
  await pointer("pointerdown", 10);
  await pointer("pointermove", 30);
  expect(target.dataset.fileBatchOver).toBe("true");
  expect(captured()).toBe(1);
  await renderProviders(session, "/next-local");
  expect(container.querySelector('[data-file-batch-side="local"]')).toBe(target);
  expect(captured()).toBeUndefined();
  expect(target.dataset.fileBatchOver).toBe("false");
  expect(selected(remote).checked).toBe(true);
  await pointer("pointerup", 30);
  expect(call).not.toHaveBeenCalled();
  await pointer("pointerdown", 10);
  await pointer("pointermove", 30);
  await pointer("pointerup", 30);
  expect(call).toHaveBeenCalledExactlyOnceWith(
    "ssh.transfers.startBatch",
    {
      source: { kind: "remote", fileSessionId: session.fileSessionId, path: "/remote" },
      target: { kind: "local", path: "/next-local" },
      names: ["note.txt"],
      localFileSessionId: session.fileSessionId,
    },
    { write: true },
  );
});
