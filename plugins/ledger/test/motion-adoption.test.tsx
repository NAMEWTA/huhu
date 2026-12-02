// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const harness = vi.hoisted(() => ({
  calls: [] as { capability: string; input: Record<string, unknown> }[],
  preview: undefined as unknown,
  confirmed: undefined as unknown,
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "vault-ledger",
    call: async (capability: string, input: Record<string, unknown>) => {
      harness.calls.push({ capability, input });
      if (capability === "ledger.imports.preview" || capability === "ledger.imports.resolve") return harness.preview;
      if (capability === "ledger.imports.confirm") return harness.confirmed;
      return null;
    },
  };
  const cycles: Record<string, unknown> = {
    "ledger.recurring.list": { revision: "r1", rows: [] },
    "ledger.accounts.list": { book: { id: "b1" }, accounts: [], zone: "UTC", businessDate: "2026-12-02", dictionary: [] },
  };
  return {
    ...actual,
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useWorkbenchTimeZone: () => ({ zone: "UTC", source: "system" }),
    WorkbenchTimeZoneStatus: () => null,
    workbenchTimeZoneOptions: () => ["UTC"],
    useTaskAutomationViews: () => undefined,
    useCapability: (capability: string) => ({ data: cycles[capability], isPending: false, isError: false, error: null, refetch: async () => undefined }),
  };
});

const { ImportWizard } = await import("../src/ui/ImportWizard.js");
const { LedgerRecurringPage } = await import("../src/ui/Recurring.js");
const { OverviewCardsDialog } = await import("../src/ui/Records.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const row = (id: string, line: number, title: string) => ({
  rowId: id,
  line,
  title,
  sourceDate: "2026-12-01",
  businessDate: "2026-12-01",
  amount: "12.00",
  state: "ready",
  diagnostic: "",
  sourceAccount: "",
  sourceDestination: "",
  sourceCategory: "",
});
const preview = () => ({
  previewId: "p1",
  expectedRevision: "1",
  inputDigest: "d",
  mappingRevision: "m",
  encoding: "UTF-8",
  counts: { ready: 2, duplicate: 0, pending: 0, invalid: 0, skipped: 0, imported: 0 },
  proposedAccounts: [],
  rows: [row("r1", 2, "午餐"), row("r2", 3, "地铁")],
});
const view = {
  book: { id: "b1", name: "账本", revision: "1", status: "active", defaultCurrency: "CNY" },
  accounts: [{ id: "a1", name: "现金", status: "active", currency: "CNY" }],
  dictionary: [],
  zone: "UTC",
  businessDate: "2026-12-02",
} as never;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  harness.calls = [];
  harness.preview = preview();
  harness.confirmed = { imported: 2 };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const click = (element: Element | null | undefined) => act(async () => void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const button = (name: string) => Array.from(document.querySelectorAll("button")).find((entry) => entry.textContent?.trim() === name || entry.getAttribute("aria-label") === name);
const panels = () => Array.from(document.querySelectorAll<HTMLElement>(".hu-step-flow-panel"));
const activePanel = () => panels().find((panel) => panel.getAttribute("data-position") === "active");
const mountWizard = (onClose = () => undefined) =>
  act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <ImportWizard view={view} onClose={onClose} />
      </MotionProvider>,
    ),
  );

async function chooseFile() {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [new File(["日期,金额\n2026-12-01,12"], "bill.csv", { type: "text/csv" })], configurable: true });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
}

async function toReview() {
  await mountWizard();
  await chooseFile();
  await click(button("预览账单"));
  await settle();
}

test("导入向导用分步条的四步：选择账单、核对账单、处理账单行、导入结果", async () => {
  await mountWizard();
  const labels = Array.from(document.querySelectorAll(".hu-step-flow-label")).map((node) => node.textContent);
  expect(labels).toEqual(["1/4 选择账单", "2/4 核对账单", "3/4 处理账单行", "4/4 导入结果"]);
  expect(activePanel()?.getAttribute("data-step")).toBe("source");
  await chooseFile();
  await click(button("预览账单"));
  await settle();
  expect(activePanel()?.getAttribute("data-step")).toBe("review");
  expect(document.activeElement?.textContent).toBe("核对账单");
  // 离开的一步惰性且对读屏隐藏，但仍挂载。
  const source = panels().find((panel) => panel.getAttribute("data-step") === "source")!;
  expect(source.hasAttribute("inert")).toBe(true);
  expect(source.getAttribute("aria-hidden")).toBe("true");
  expect(document.querySelector('input[type="file"]')).not.toBeNull();
});

test("第 3 步返回核对：已核对的行和勾选保持原样，不重新读取账单", async () => {
  await toReview();
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[aria-label^="导入第"]'));
  expect(boxes().map((box) => box.checked)).toEqual([true, true]);
  await click(boxes()[1]);
  expect(boxes().map((box) => box.checked)).toEqual([true, false]);
  await click(button("处理第 2 行"));
  expect(activePanel()?.getAttribute("data-step")).toBe("fix");
  expect(document.activeElement?.textContent).toBe("处理账单行");
  await click(button("返回核对"));
  expect(activePanel()?.getAttribute("data-step")).toBe("review");
  expect(boxes().map((box) => box.checked)).toEqual([true, false]);
  expect(harness.calls.filter(({ capability }) => capability === "ledger.imports.preview")).toHaveLength(1);
});

test("取消导入时撤销暂存的预览，不留半途导入；确认后只提交一次并显示结果", async () => {
  const onClose = vi.fn();
  await mountWizard(onClose);
  await chooseFile();
  await click(button("预览账单"));
  await settle();
  await click(button("取消导入"));
  await settle();
  expect(harness.calls.some(({ capability, input }) => capability === "ledger.imports.cancel" && input["previewId"] === "p1")).toBe(true);
  expect(onClose).toHaveBeenCalledTimes(1);

  harness.calls = [];
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <ImportWizard key="again" view={view} onClose={() => undefined} />
      </MotionProvider>,
    ),
  );
  await chooseFile();
  await click(button("预览账单"));
  await settle();
  const confirm = button("确认导入")!;
  await click(confirm);
  await click(confirm);
  await settle();
  expect(harness.calls.filter(({ capability }) => capability === "ledger.imports.confirm")).toHaveLength(1);
  expect(activePanel()?.getAttribute("data-step")).toBe("result");
  expect(activePanel()?.textContent).toContain("已导入 2 笔流水");
});

const cycleHost = (onSection?: string) => (
  <MotionProvider preference="reduced">
    <LedgerRecurringPage
      book={{ id: "b1", name: "账本", revision: "1", status: "active", defaultCurrency: "CNY" } as never}
      readOnly={false}
      onNavigate={undefined}
      linkedPlanId={undefined}
      headingRef={undefined}
      registerLeaveGuard={undefined}
      target={undefined}
      loans={<p>贷款面板{onSection}</p>}
    />
  </MotionProvider>
);

test("固定收支与贷款用滑动分类：点击与方向键走同一条选择路径，选中项与面板一致", async () => {
  await act(() => root.render(cycleHost()));
  const tabs = () => Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]'));
  expect(tabs().map((tab) => [tab.textContent, tab.getAttribute("aria-selected")])).toEqual([
    ["固定收支", "true"],
    ["贷款", "false"],
  ]);
  expect(document.querySelector('[role="tabpanel"]')?.textContent).toContain("固定收支");
  await click(tabs()[1]);
  expect(tabs()[1]?.getAttribute("aria-selected")).toBe("true");
  expect(document.querySelector('[role="tabpanel"]')?.textContent).toContain("贷款面板");
  await act(async () => void tabs()[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true })));
  expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
});

test("总览卡片排序：上/下移按钮改写草稿顺序，取消还原由调用方草稿负责", async () => {
  let cards = [
    { id: "summary", visible: true },
    { id: "recent", visible: true },
    { id: "balances", visible: true },
  ] as never[];
  const render = () =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <OverviewCardsDialog
            cards={cards as never}
            error={undefined}
            working={false}
            onChange={(next) => {
              cards = next as never[];
              void render();
            }}
            onSave={() => undefined}
            onClose={() => undefined}
          />
        </MotionProvider>,
      ),
    );
  await render();
  const order = () => Array.from(document.querySelectorAll(".hu-sortable-item label")).map((label) => label.textContent?.trim());
  expect(order()).toEqual(["本月汇总", "最近流水", "账户余额"]);
  await click(button("上移账户余额"));
  expect(order()).toEqual(["本月汇总", "账户余额", "最近流水"]);
  expect((button("上移本月汇总") as HTMLButtonElement).disabled).toBe(true);
  expect((button("下移最近流水") as HTMLButtonElement).disabled).toBe(true);
});
