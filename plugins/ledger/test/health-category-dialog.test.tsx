// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { CapabilityError } from "@huhu/workbench";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HealthCategoryDialog } from "../src/ui/HealthCategoryDialog.js";
import type { HealthCategories } from "../src/shared/reports.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
const h = vi.hoisted(() => ({
  engine: { vaultId: "test", call: vi.fn(), readOperation: vi.fn() },
  refresh: vi.fn(),
  prefs: { revision: "1", healthCategories: null as HealthCategories | null },
}));
vi.mock("@huhu/workbench", async (original) => ({
  ...(await original<typeof import("@huhu/workbench")>()),
  useEngine: () => h.engine,
  useQueryClient: () => ({ invalidateQueries: h.refresh }),
  useCapability: (name: string) => ({
    data:
      name === "ledger.accounts.list"
        ? {
            book: { id: "b", status: "active" },
            dictionary: [{ kind: "category", id: "c", name: "应收", status: "active" }],
          }
        : h.prefs,
  }),
}));
const close = vi.fn();
const capability = "ledger.reports.savePreferences";
const render = () =>
  act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <HealthCategoryDialog bookId="b" presentation={{ open: true, onClosed: vi.fn() }} close={close} />
      </MotionProvider>,
    ),
  );
let root: ReturnType<typeof createRoot>;
let host: HTMLElement;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  h.prefs = { revision: "1", healthCategories: null };
  h.engine = { vaultId: "test", call: vi.fn(), readOperation: vi.fn() };
  h.refresh.mockReset();
  close.mockReset();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await render();
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const check = () => document.querySelector<HTMLInputElement>('input[name="passiveIncome"]')!;
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((el) => el.textContent?.trim() === label)!;
test("无关流水推进账本版本时保留已选分类，保存仍使用最新版本", async () => {
  await act(() => check().click());
  h.prefs = { ...h.prefs, revision: "2" };
  await render();
  expect(check().checked).toBe(true);
  h.engine.call.mockResolvedValue({ ...h.prefs, revision: "3" });
  await act(async () => button("保存分类").click());
  expect(h.engine.call).toHaveBeenCalledWith(
    capability,
    { bookId: "b", expectedRevision: "2", healthCategories: { passiveIncome: ["c"], insurance: [] } },
    expect.objectContaining({ write: true }),
  );
  expect(close).toHaveBeenCalledOnce();
});
test.each(["保存分类", "恢复默认分类"])("%s 断流只按原意图查询，退出重开仍不发第二笔", async (label) => {
  h.prefs = { revision: "2", healthCategories: { passiveIncome: [], insurance: [] } };
  await render();
  await act(() => check().click());
  h.engine.call.mockRejectedValue(new Error("响应丢失"));
  h.engine.readOperation.mockRejectedValue(new Error("断流"));
  await act(async () => button(label).click());
  const options = h.engine.call.mock.calls[0]![2];
  expect(options.intentKey).toBeTruthy();
  expect(options.idempotencyKey).toBe(options.intentKey);
  expect(h.engine.readOperation.mock.calls[0]?.[0]).toEqual({ capability, intentKey: options.intentKey });
  expect(button("保存分类").disabled).toBe(true);
  expect(button("恢复默认分类").disabled).toBe(true);
  expect(close).not.toHaveBeenCalled();
  await act(() => root.render(null));
  await render();
  await act(async () => button("保存分类").click());
  expect(h.engine.call).toHaveBeenCalledOnce();
  h.engine.readOperation.mockResolvedValue({ capability, state: "completed" });
  await act(async () => button("核对保存结果").click());
  expect(h.engine.readOperation.mock.calls.at(-1)?.[0]).toEqual({ capability, intentKey: options.intentKey });
  expect(h.engine.call).toHaveBeenCalledOnce();
  expect(h.refresh).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

test("明确拒绝在窗口重开后到达，只解开原保存，不复活旧窗口或误查未受理的操作", async () => {
  let reject!: (error: Error) => void;
  h.engine.call.mockReturnValueOnce(
    new Promise<void>((_, fail) => {
      reject = fail;
    }),
  );
  await act(async () => button("保存分类").click());
  await act(() => root.render(null));
  await render();
  expect(button("保存分类").disabled).toBe(true);
  await act(async () => reject(new CapabilityError("VERSION_CONFLICT", "已拒绝", { outcome: "rejected" })));
  expect(button("保存分类").disabled).toBe(false);
  expect(h.engine.readOperation).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(document.body.textContent).not.toContain("已拒绝");
  h.engine.call.mockResolvedValue({ ...h.prefs, revision: "2" });
  await act(async () => button("保存分类").click());
  expect(h.engine.call).toHaveBeenCalledTimes(2);
  expect(h.engine.call.mock.calls[1]![2].intentKey).not.toBe(h.engine.call.mock.calls[0]![2].intentKey);
});
