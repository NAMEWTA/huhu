// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider, WorkbenchToaster } from "@huhu/ui";
import { CapabilityError, checkExitParticipants, localExitRequest, type ExitRequest } from "@huhu/workbench";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useRecordDeletion } from "../src/ui/record-deletion.js";

const client = vi.hoisted(() => ({
  vaultId: "vault-a",
  call: vi.fn(),
  readOperation: vi.fn(),
  invalidateQueries: vi.fn(),
}));
vi.mock("@huhu/workbench", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@huhu/workbench")>()),
  useEngine: () => client,
  useQueryClient: () => client,
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let root: ReturnType<typeof createRoot>;
let version: string;
const batch = "ledger.records.confirmBatch";
const preview = "ledger.records.previewBatch";
const button = (label: string) => [...document.querySelectorAll("button")].find((item) => item.textContent === label)!;
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const click = (label: string) =>
  act(async () => {
    button(label).click();
  });

function Records() {
  const { owner, pending } = useRecordDeletion();
  return pending ? <span>已隐藏 {pending.recordId}</span> : <button onClick={() => owner.start("book-a", "record-a", version)}>删除流水</button>;
}
const render = (ledger: boolean) =>
  act(async () => {
    root.render(
      <MotionProvider preference="reduced">
        <WorkbenchToaster />
        {ledger ? <Records /> : <main>知识库</main>}
      </MotionProvider>,
    );
  });
async function leaveRecords() {
  await click("删除流水");
  expect(document.body.textContent).toContain("已隐藏 record-a");
  await render(false);
  await advance(1);
  expect(document.body.textContent).toContain("5 秒后删除");
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
      this.querySelector<HTMLElement>("[autofocus]")?.focus();
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  version = "v1";
  client.vaultId = "vault-a";
  client.invalidateQueries.mockReset();
  client.readOperation.mockReset();
  client.call.mockReset().mockImplementation(async (name: string, input: { selection: { recordRevision: string }[] }) => {
    if (name === "ledger.records.list") return { book: { id: "book-a", revision: "book-latest" } };
    if (input.selection[0]?.recordRevision !== version) throw new CapabilityError("VERSION_CONFLICT", "流水已变更");
    if (name === preview) return { previewId: "p1" };
    if (name === batch) return { count: 1 };
    throw new Error("意外调用");
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await render(true);
});
afterEach(async () => {
  await act(async () => {
    button("取消离开")?.click();
    await vi.advanceTimersByTimeAsync(10000);
  });
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("立即切至知识库并返回仍隐藏原行，第 4 秒跨页撤销原版本，零调用", async () => {
  await leaveRecords();
  expect(await checkExitParticipants(localExitRequest("navigation"))).toBe(true);
  await render(true);
  expect(document.body.textContent).toContain("已隐藏 record-a");
  await render(false);
  await advance(3999);
  expect(document.body.textContent).toContain("1 秒后删除");
  await click("撤销");
  await advance(3000);
  await render(true);
  expect(button("删除流水")).toBeDefined();
  expect(client.call).not.toHaveBeenCalled();
  expect(await checkExitParticipants(localExitRequest("vault"))).toBe(true);
});

test("第 4999 毫秒仍可撤销，满 5 秒仅对原库原账本原版本提交一次", async () => {
  await leaveRecords();
  await advance(4998);
  expect(client.call).not.toHaveBeenCalled();
  await advance(1);
  const input = { bookId: "book-a", expectedRevision: "book-latest", selection: [{ recordId: "record-a", recordRevision: "v1" }], action: { kind: "delete" } };
  expect(client.call).toHaveBeenNthCalledWith(2, preview, input);
  const key = client.call.mock.calls[2]![2].intentKey;
  expect(key).toEqual(expect.any(String));
  expect(client.call).toHaveBeenNthCalledWith(3, batch, { ...input, previewId: "p1" }, { write: true, intentKey: key, idempotencyKey: key });
  await advance(5000);
  expect(client.call).toHaveBeenCalledTimes(3);
  expect(client.invalidateQueries).toHaveBeenCalledOnce();
});

test("外部更新变更流水版本，拒绝删除并告知，不能用新版本重试", async () => {
  await leaveRecords();
  version = "v2";
  await advance(5100);
  expect(client.call.mock.calls.map(([name]) => name)).toEqual(["ledger.records.list", preview]);
  expect(document.body.textContent).toContain("已拒绝删除并保留最新版本");
  expect(version).toBe("v2");
});

test("原连接换库时不向新库提交", async () => {
  await leaveRecords();
  client.vaultId = "vault-b";
  await advance(5100);
  expect(client.call).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain("原资料库已切换");
});

function exit(reason: "window" | "vault", signal = new AbortController().signal) {
  const waitForUser = vi.fn();
  const request: ExitRequest = {
    reason,
    signal,
    waitForUser(decision) {
      waitForUser();
      return decision;
    },
  };
  const result = checkExitParticipants(request);
  expect(waitForUser).toHaveBeenCalledOnce();
  return result;
}

test.each(["window", "vault"] as const)("%s 明确选择撤销并离开，弹窗期间冻结倒计时", async (reason) => {
  await leaveRecords();
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit(reason);
  });
  expect(document.querySelector("dialog[open]")?.textContent).toContain("立即删除并离开");
  expect(document.activeElement).toBe(button("取消离开"));
  await advance(9000);
  await click("撤销删除并离开");
  expect(await result).toBe(true);
  expect(client.call).not.toHaveBeenCalled();
});

test("取消切库后继续剩余宽限，再关窗立即删，等待确认写入才放行", async () => {
  await leaveRecords();
  await advance(3999);
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("vault");
  });
  await advance(6100);
  await click("取消离开");
  expect(await result).toBe(false);
  await advance(999);
  expect(client.call).not.toHaveBeenCalled();
  let finish!: () => void;
  const hold = new Promise<void>((resolve) => {
    finish = resolve;
  });
  client.call
    .mockResolvedValueOnce({ book: { revision: "r" } })
    .mockResolvedValueOnce({ previewId: "p" })
    .mockReturnValueOnce(hold);
  await act(async () => {
    result = exit("window");
  });
  await click("立即删除并离开");
  const settled = vi.fn();
  void result.then(settled);
  await advance(5000);
  expect(settled).not.toHaveBeenCalled();
  await act(async () => {
    finish();
    expect(await result).toBe(true);
  });
  expect(client.call).toHaveBeenCalledTimes(3);
});

test("宿主中止结算恢复计时，第二次结算遇并发冲突拒绝离开", async () => {
  await leaveRecords();
  const controller = new AbortController();
  let result!: Promise<boolean>;
  await act(async () => {
    result = exit("window", controller.signal);
  });
  await act(async () => {
    controller.abort();
    expect(await result).toBe(false);
  });
  await advance(1000);
  expect(document.body.textContent).toContain("4 秒后删除");
  version = "v2";
  await act(async () => {
    result = exit("vault");
  });
  await click("立即删除并离开");
  expect(await result).toBe(false);
  expect(client.call).toHaveBeenCalledTimes(2);
});

test("确认失联按同一意图查回执，不重发写入", async () => {
  await leaveRecords();
  client.call
    .mockResolvedValueOnce({ book: { revision: "r" } })
    .mockResolvedValueOnce({ previewId: "p" })
    .mockRejectedValueOnce(new TypeError("offline"));
  client.readOperation.mockResolvedValueOnce({ state: "completed" });
  await advance(7000);
  expect(client.readOperation).toHaveBeenCalledWith({ capability: batch, intentKey: client.call.mock.calls[2]![2].intentKey });
  expect(client.call).toHaveBeenCalledTimes(3);
});
