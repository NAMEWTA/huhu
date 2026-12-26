// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode, useEffect, useSyncExternalStore } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TransferCenter } from "../src/ui/TransferCenter.js";
import {
  TransferJob as TransferJobSchema,
  type TransferJob,
  TransferQueue as TransferQueueSchema,
  type TransferQueue,
} from "../src/shared/transfers.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const call = vi.fn(async (_capability: string, _input?: unknown, _options?: unknown): Promise<unknown> => ({}));
const engine = { call, vaultId: "fixture-vault" };
type Notice = { type: "entity.changed"; payload: { kind: "ssh-transfer"; id: string; op: "updated" } };
let snapshot: TransferQueue;
let incoming: TransferQueue;
const listeners = new Set<() => void>();
const engineListeners = new Set<(notice: Notice) => void>();
function readQueue() {
  snapshot = incoming;
  for (const notify of listeners) notify();
}
const queries = { invalidateQueries: vi.fn(async (_args: unknown) => readQueue()) };
vi.mock("@huhu/workbench", () => ({
  useEngine: () => engine,
  useQueryClient: () => queries,
  useEngineEvents: (receive: (notice: Notice) => void) => {
    useEffect(() => {
      engineListeners.add(receive);
      return () => {
        engineListeners.delete(receive);
      };
    }, [receive]);
  },
  useCapability: (name: string) => {
    if (name !== "ssh.transfers.list") throw new Error("Unexpected capability");
    const data = useSyncExternalStore(
      (notify) => {
        listeners.add(notify);
        return () => {
          listeners.delete(notify);
        };
      },
      () => snapshot,
    );
    return { data, error: null, refetch: async () => readQueue() };
  },
}));

const local = { kind: "local", path: "/tmp/report.bin" } as const;
const fileSessionId = "11111111-1111-4111-8111-111111111111";
const remote = {
  kind: "remote",
  path: "/home/test/report.bin",
  fileSessionId,
  session: {
    fileSessionId,
    connectionId: "connection",
    hostId: "host",
    name: "主机",
    user: "u",
    host: "h",
    port: 22,
    state: "ready",
  },
} as const satisfies TransferJob["source"];
const fixtureIds = new Map<string, string>();
function transferId(name: string): string {
  const existing = fixtureIds.get(name);
  if (existing) return existing;
  const next = "00000000-0000-4000-8000-" + (fixtureIds.size + 1).toString().padStart(12, "0");
  fixtureIds.set(name, next);
  return next;
}
function job(id: string, state: TransferJob["state"], patch: Partial<TransferJob> = {}): TransferJob {
  return TransferJobSchema.parse({
    transferId: transferId(id),
    source: { ...local, path: "/tmp/" + id + ".bin" },
    target: {
      ...remote,
      path: "/home/test/" + id + ".bin",
      session: { ...remote.session, connectionId: "connection-" + id },
    },
    state,
    bytes: 2048,
    total: 8192,
    bytesPerSecond: 1024,
    ...patch,
  });
}
const queue = (...jobs: TransferJob[]): TransferQueue =>
  TransferQueueSchema.parse({ jobs, batches: [], liveLimit: 8, parallel: 8, canQueue: true });

let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  call.mockClear();
  fixtureIds.clear();
  queries.invalidateQueries.mockClear();
  incoming = snapshot = queue();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  expect(listeners.size).toBe(0);
  expect(engineListeners.size).toBe(0);
  vi.unstubAllGlobals();
});
async function mount(...jobs: TransferJob[]) {
  incoming = snapshot = queue(...jobs);
  await act(async () => root.render(<TransferCenter onOrigin={() => {}} />));
}
async function publish(...jobs: TransferJob[]) {
  await act(async () => {
    incoming = queue(...jobs);
    for (const listener of engineListeners) {
      listener({
        type: "entity.changed",
        payload: { kind: "ssh-transfer", id: jobs[0]?.transferId ?? "history", op: "updated" },
      });
    }
  });
}
function row(id: string) {
  const element = host.querySelector<HTMLElement>(
    `[data-testid="ssh-transfer-row"][data-transfer-id="${transferId(id)}"]`,
  );
  if (!element) throw new Error("Missing transfer row " + id);
  return element;
}
function progress(id: string) {
  return row(id).querySelector<HTMLProgressElement>("progress");
}
function dots(id: string) {
  return row(id).querySelector('[data-testid="ssh-transfer-dot-progress"]');
}
function matrix(id: string) {
  return row(id).querySelector('[data-testid="ssh-transfer-matrix-check"]');
}
function button(inside: ParentNode, label: string) {
  const element = [...inside.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.trim() === label,
  );
  if (!element) throw new Error("Missing action " + label);
  return element;
}
const click = (element: HTMLElement) => act(async () => element.click());

test("显示真实字节与二进制进位单位；点阵只随真实进度填充，不以时间推进", async () => {
  const first = job("stream", "running");
  await mount(
    first,
    job("sizeMB", "running", { bytes: 1024 ** 2, total: 2 * 1024 ** 2, bytesPerSecond: 1024 ** 2 }),
    job("sizeGB", "running", { bytes: 1024 ** 3, total: 2 * 1024 ** 3, bytesPerSecond: 1024 ** 3 }),
    job("small", "running", { bytes: 7, total: 20, bytesPerSecond: 3 }),
  );
  expect(progress("stream")?.value).toBe(2048);
  expect(progress("stream")?.max).toBe(8192);
  expect(dots("stream")?.querySelectorAll("[data-filled]")).toHaveLength(8);
  expect(row("stream").textContent).toContain("2.0 KB / 8.0 KB");
  expect(row("stream").textContent).toContain("1.0 KB/s");
  expect(row("stream").textContent).toContain("约 6 秒");
  expect(row("sizeMB").textContent).toContain("1.0 MB/s");
  expect(row("sizeGB").textContent).toContain("1.0 GB/s");
  expect(row("small").textContent).toContain("7 B / 20 B");
  expect(row("small").textContent).toContain("3 B/s");
  expect(matrix("stream")).toBeNull();
  expect(progress("stream")?.getAttribute("aria-valuetext")).toContain("2048 B / 8192 B");
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 12))));
  expect(progress("stream")?.value).toBe(2048);
  await publish({ ...first, bytes: 8191 });
  expect(row("stream").textContent).toContain("99% 字节");
  expect(row("stream").textContent).not.toContain("100%");
  expect(matrix("stream")).toBeNull();
});

test("同一传输任务暂停/恢复保留已处理偏移，只有真实引擎事件更新进度和剩余时间", async () => {
  const first = job("resume", "running");
  await mount(first);
  await click(button(row("resume"), "暂停"));
  expect(call).toHaveBeenCalledWith("ssh.transfers.pause", { transferId: transferId("resume") }, { write: true });
  // No optimistic state or synthetic progress before the actual snapshot.
  expect(row("resume").dataset.state).toBe("running");
  await publish({ ...first, state: "paused", bytesPerSecond: 0 });
  expect(row("resume").dataset.state).toBe("paused");
  expect(progress("resume")?.value).toBe(2048);
  expect(dots("resume")?.querySelectorAll("[data-filled]")).toHaveLength(8);
  expect(row("resume").textContent).not.toContain("/s");
  expect(row("resume").textContent).not.toContain("约 ");
  await click(button(row("resume"), "继续"));
  expect(call).toHaveBeenCalledWith("ssh.transfers.resume", { transferId: transferId("resume") }, { write: true });
  expect(progress("resume")?.value).toBe(2048);
  await publish({ ...first, state: "running", bytesPerSecond: 0 });
  expect(progress("resume")?.value).toBe(2048);
  expect(row("resume").textContent).toContain("0 B/s");
  await publish({ ...first, state: "running", bytes: 4096, bytesPerSecond: 2048 });
  expect(progress("resume")?.value).toBe(4096);
  expect(dots("resume")?.querySelectorAll("[data-filled]")).toHaveLength(16);
  expect(row("resume").textContent).toContain("约 2 秒");
  expect(queries.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["fixture-vault", "ssh.transfers.list"] });
  expect(matrix("resume")).toBeNull();
});

test("未知总量、空文件、等待冲突和目录不制造点阵或百分比", async () => {
  await mount(
    job("unknown", "running", { bytes: 512, total: null, bytesPerSecond: 32 }),
    job("empty", "running", { bytes: 0, total: 0, bytesPerSecond: 0 }),
    job("waiting", "waiting", { bytes: 0 }),
    job("directory", "checking", { directory: true, bytes: 0, total: null }),
    job("retry", "queued", { bytes: 0 }),
    job("inconsistent", "running", { bytes: 9000, total: 8192 }),
  );
  for (const id of ["unknown", "empty", "waiting", "directory", "retry", "inconsistent"]) {
    expect(progress(id)).toBeNull();
    expect(dots(id)).toBeNull();
    expect(matrix(id)).toBeNull();
    expect(row(id).textContent).not.toMatch(/\d+%/);
  }
  expect(row("unknown").textContent).toContain("512 B");
  expect(row("unknown").textContent).toContain("总量未知");
  expect(row("empty").textContent).toContain("空文件");
  expect(row("inconsistent").textContent).toContain("字节记录待核对");
});

test("字节全部处理不等于目标已提交，只有核实成功才显示 matrix-check", async () => {
  const full = { bytes: 8192, total: 8192, bytesPerSecond: 0 };
  await mount(
    job("running", "running", full),
    job("committing", "committing", { ...full, recovery: { stagingPath: "/tmp/.part" } }),
    job("uncertain", "uncertain", { ...full, recovery: { stagingPath: "/tmp/.part", backupPath: "/tmp/.old" } }),
    job("failed", "failed", { ...full, message: "续传前缀不匹配" }),
    job("cancelled", "cancelled", full),
    job("skipped", "skipped", full),
    job("completed", "completed", full),
    job("dirty", "completed", { ...full, recovery: { stagingPath: "/tmp/.part" } }),
  );
  for (const id of ["running", "committing", "uncertain", "failed", "cancelled", "skipped", "dirty"]) {
    expect(matrix(id)).toBeNull();
  }
  expect(row("running").textContent).toContain("未确认提交");
  expect(row("uncertain").textContent).toContain("提交结果待核实");
  expect(row("failed").textContent).toContain("续传前缀不匹配");
  expect(row("dirty").textContent).toContain("完成记录待核对");
  expect(matrix("completed")).not.toBeNull();
  expect(row("completed").textContent).toContain("已校验并提交");
});

test("已打开的真实详情随引擎事件更新，不保留过期字节或丢失恢复信息", async () => {
  const first = job("detail", "running");
  await mount(first);
  const trigger = row("detail").querySelector<HTMLButtonElement>("button[aria-haspopup='menu']")!;
  await click(trigger);
  const menu = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  const action = [...menu.querySelectorAll<HTMLElement>("[role='menuitem']")].find(
    (item) => item.textContent?.trim() === "传输详情",
  );
  expect(action).toBeTruthy();
  await click(action!);
  const dialog = () =>
    host.querySelector<HTMLDialogElement>("dialog[open]") ?? document.querySelector<HTMLDialogElement>("dialog[open]");
  expect(dialog()?.textContent).toContain("2.0 KB / 8.0 KB");
  await publish({
    ...first,
    bytes: 8192,
    state: "uncertain",
    bytesPerSecond: 0,
    recovery: { stagingPath: "/tmp/.part", backupPath: "/tmp/.old" },
  });
  expect(dialog()?.textContent).toContain("8.0 KB / 8.0 KB");
  expect(dialog()?.textContent).toContain("提交结果待核实");
  expect(dialog()?.textContent).toContain("/tmp/.part");
  expect(dialog()?.textContent).toContain("/tmp/.old");
  expect(dialog()?.textContent).not.toContain("已校验并提交");
  await publish({ ...first, bytes: 8192, state: "completed", bytesPerSecond: 0 });
  expect(dialog()?.textContent).toContain("已校验并提交");
  expect(dialog()?.textContent).not.toContain("/tmp/.part");
  await publish();
  expect(dialog()?.textContent).toContain("任务已不在传输列表中");
  expect(dialog()?.textContent).not.toContain("已校验并提交");
});
