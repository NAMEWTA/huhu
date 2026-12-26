// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { LedgerMoneySummary, RecordAmount, ledgerMonthRange } from "../src/ui/presentation.js";
import { LedgerCalendar } from "../src/ui/Reports.js";
import { useRecordDrill } from "../src/ui/RecordDrill.js";
import { HealthChart, MonthlyTrend } from "../src/ui/ReportCharts.js";
import type { DictionaryItem } from "../src/shared/entries.js";
import type { RecordFilterDraft } from "../src/ui/Records.js";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const harness = vi.hoisted(() => ({
  calls: [] as { capability: string; input: Record<string, unknown>; options?: unknown }[],
  preview: undefined as unknown,
  previewError: undefined as Error | undefined,
  confirmed: undefined as unknown,
  saved: undefined as unknown,
  cancelFailure: false,
  calendarResponseLost: false,
  recordQueries: [] as unknown[],
  budgetQueries: [] as unknown[],
  reads: [] as string[],
  records: undefined as unknown,
  recordSearchPending: false,
  recordDictionary: [] as DictionaryItem[],
  recurring: [] as unknown[],
  accountId: "a1",
}));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "vault-ledger",
    endpoint: { host: { kind: "desktop" } },
    call: async (capability: string, input: Record<string, unknown>, options?: unknown) => {
      harness.calls.push({ capability, input, options });
      if (capability === "ledger.imports.preview") {
        if (harness.previewError) throw harness.previewError;
        return harness.preview;
      }
      if (capability === "ledger.imports.resolve") return harness.preview;
      if (capability === "ledger.imports.confirm") return harness.confirmed;
      if (capability === "ledger.mappings.save") return harness.saved;
      if (capability === "ledger.imports.cancel") {
        if (harness.cancelFailure) throw new Error("暂时无法取消预览");
        return { cancelled: true };
      }
      if (capability === "ledger.recurring.editCalendar" && harness.calendarResponseLost)
        throw new Error("日历保存回执中断");
      if (capability === "ledger.recurring.create" || capability === "ledger.recurring.editCalendar")
        return { plan: {} };
      return null;
    },
  };
  const cycles: Record<string, unknown> = {
    get "ledger.recurring.list"() {
      return { revision: "r1", rows: harness.recurring };
    },
    "ledger.reports.preferences": {
      revision: "1",
      cards: [
        { id: "balances", visible: true },
        { id: "recent", visible: false },
        { id: "summary", visible: false },
      ],
    },
    "ledger.budgets.list": {
      revision: "1",
      budgets: [],
      totals: ["CNY", "USD"].map((currency) => ({
        type: "fixed",
        direction: "expense",
        currency,
        actualMinor: "200",
        limitMinor: "300",
      })),
    },
    "ledger.overview.activity": {
      budgetTotals: [],
      recurring: { rules: 0, enabled: 0, failedPeriods: 0 },
      loans: { count: 0 },
    },
    get "ledger.accounts.list"() {
      return {
        book: { id: "b1" },
        accounts: [
          {
            id: harness.accountId,
            name: "现金",
            status: "active",
            currency: "CNY",
            balanceMinor: "123450",
            type: "cash",
            labels: { accountTypeId: null, bankId: null },
          },
        ],
        zone: "UTC",
        businessDate: "2026-12-02",
        dictionary: harness.recordDictionary,
      };
    },
  };
  return {
    ...actual,
    useEngine: () => engine,
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useWorkbenchTimeZone: () => ({ zone: "UTC", lastKnownZone: "UTC", source: "system" }),
    WorkbenchTimeZoneStatus: () => null,
    workbenchTimeZoneOptions: () => ["UTC"],
    useCapability: (capability: string, input: unknown, options?: { enabled?: boolean }) => {
      if (options?.enabled !== false) harness.reads.push(capability);
      if (capability === "ledger.records.list") harness.recordQueries.push(input);
      if (capability === "ledger.budgets.list" && options?.enabled !== false) harness.budgetQueries.push(input);
      const isPending =
        capability === "ledger.records.list" &&
        harness.recordSearchPending &&
        Boolean((input as { filters?: { query?: string } }).filters?.query);
      return {
        data: capability === "ledger.records.list" ? (isPending ? undefined : harness.records) : cycles[capability],
        isPending,
        isError: false,
        error: null,
        refetch: async () => undefined,
      };
    },
  };
});

const { ImportWizard } = await import("../src/ui/ImportWizard.js");
const { LedgerRecurringPage } = await import("../src/ui/Recurring.js");
const { RecordsSection } = await import("../src/ui/Records.js");
const { Overview, OverviewCardsDialog, overviewBalances } = await import("../src/ui/Overview.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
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
  source: "csv",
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
  harness.recurring = [];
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
  harness.previewError = undefined;
  harness.confirmed = { imported: 2 };
  harness.cancelFailure = false;
  harness.calendarResponseLost = false;
  harness.saved = undefined;
  harness.recordQueries = [];
  harness.budgetQueries = [];
  harness.reads = [];
  harness.recordSearchPending = false;
  harness.recordDictionary = [];
  harness.accountId = "a1";
  harness.records = {
    book: (view as { book: unknown }).book,
    total: 50,
    totals: [],
    rows: [
      {
        title: "午餐",
        businessDate: "2026-12-02",
        attachments: [],
        record: { id: "r1", type: "expense", accountId: "a1", currency: "CNY", amountMinor: "100" },
      },
    ],
  };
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
const click = (element: Element | null | undefined) =>
  act(
    async () =>
      void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })),
  );
const button = (name: string) =>
  Array.from(document.querySelectorAll("button")).find(
    (entry) => entry.textContent?.trim() === name || entry.getAttribute("aria-label") === name,
  );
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

async function chooseFile(file = new File(["日期,金额\n2026-12-01,12"], "bill.csv", { type: "text/csv" })) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
  await vi.waitFor(() => expect(button("预览账单") ?? button("更换来源并预览")).toBeDefined());
  await vi.waitFor(() =>
    expect((button("预览账单") ?? button("更换来源并预览"))?.hasAttribute("disabled")).toBe(false),
  );
}

async function toReview() {
  await mountWizard();
  await previewBill();
}

async function previewBill() {
  await chooseFile();
  await click(button("预览账单"));
  await act(async () => {
    await vi.waitFor(() =>
      expect(harness.calls.at(-1)).toMatchObject({
        capability: "ledger.imports.preview",
        input: { fileName: "bill.csv" },
      }),
    );
  });
  await vi.waitFor(() => expect(activePanel()?.getAttribute("data-step")).toBe("review"));
}

test("导入向导用分步条的四步：选择账单、核对账单、处理账单行、导入结果", async () => {
  await mountWizard();
  const labels = Array.from(document.querySelectorAll(".hu-step-flow-steps > li")).map((node) => node.textContent);
  expect(labels).toEqual(["1/4 选择账单", "2/4 核对账单", "3/4 处理账单行", "4/4 导入结果"]);
  expect(activePanel()?.getAttribute("data-step")).toBe("source");
  const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const chooser = button("选择文件")!;
  const invokePicker = vi.spyOn(fileInput, "click");
  expect(fileInput.hidden).toBe(true);
  expect(chooser.tabIndex).toBe(0);
  expect(document.activeElement).toBe(chooser);
  await click(chooser);
  expect(invokePicker).toHaveBeenCalledOnce();
  expect(activePanel()?.textContent).not.toContain("bill.csv");
  await chooseFile();
  expect(activePanel()?.textContent?.match(/bill\.csv/g)).toEqual(["bill.csv"]);
  expect(activePanel()?.textContent).toContain("账本业务日按资料库时区确定");
  expect(activePanel()?.querySelector<HTMLSelectElement>('select[name="zone"]')?.value).toBe("UTC");
  await click(button("预览账单"));
  await vi.waitFor(() => expect(activePanel()?.getAttribute("data-step")).toBe("review"));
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
  await previewBill();
  await click(button("取消导入"));
  await settle();
  expect(
    harness.calls.some(
      ({ capability, input }) => capability === "ledger.imports.cancel" && input["previewId"] === "p1",
    ),
  ).toBe(true);
  expect(onClose).toHaveBeenCalledTimes(1);

  harness.calls = [];
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <ImportWizard key="again" view={view} onClose={() => undefined} />
      </MotionProvider>,
    ),
  );
  await previewBill();
  await vi.waitFor(() => expect(button("确认导入")?.disabled).toBe(false));
  const confirm = button("确认导入")!;
  await click(confirm);
  await click(confirm);
  await vi.waitFor(() => expect(activePanel()?.getAttribute("data-step")).toBe("result"));
  expect(harness.calls.filter(({ capability }) => capability === "ledger.imports.confirm")).toHaveLength(1);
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
      target={undefined}
      loans={<p>贷款面板{onSection}</p>}
    />
  </MotionProvider>
);

test("固定收支与贷款用滑动分类：点击与方向键走同一条选择路径，选中项与面板一致", async () => {
  await act(() => root.render(cycleHost()));
  expect(
    document.querySelector(".hu-page-body > .hu-stack > .hu-swipe-categories")?.getAttribute("data-panel-layout"),
  ).toBe("content");
  const tabs = () => Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]'));
  expect(tabs().map((tab) => [tab.textContent, tab.getAttribute("aria-selected")])).toEqual([
    ["固定收支", "true"],
    ["贷款", "false"],
  ]);
  expect(document.querySelector('[role="tabpanel"]')?.textContent).toContain("固定收支");
  await click(tabs()[1]);
  expect(tabs()[1]?.getAttribute("aria-selected")).toBe("true");
  expect(document.querySelector('[role="tabpanel"]')?.textContent).toContain("贷款面板");
  await act(
    async () =>
      void tabs()[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true })),
  );
  expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
});

test("折叠已生成回执不隐藏失败业务日与重试操作", async () => {
  harness.recurring = [
    {
      rule: {
        id: "rent",
        planId: "plan",
        title: "房租",
        amountMinor: "1250",
        currency: "CNY",
        startOn: "2026-12-02",
        frequency: "monthly",
      },
      plan: { planId: "plan", intent: "enabled", state: "scheduled" },
      periods: [
        { periodId: "one", date: "2026-12-02", state: "generated", recordId: "paid" },
        { periodId: "two", date: "2027-01-02", state: "failed", error: "账户已停用" },
      ],
    },
  ];
  await act(() => root.render(cycleHost()));
  const trigger = [...host.querySelectorAll("button")].find((item) => item.textContent?.includes("期次与回执"))!;
  const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  expect(panel.hidden).toBe(true);
  await click(trigger);
  expect(panel.textContent).toContain("2026-12-02");
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await click(trigger);
  const retry = button("重试原期次")!;
  expect(retry.closest("[hidden]")).toBeNull();
  expect(retry.closest('[role="alert"]')?.textContent).toContain("2027-01-02 · 账户已停用");
  await click(retry);
  expect(harness.calls.at(-1)).toMatchObject({
    capability: "ledger.recurring.retry",
    input: { ruleId: "rent", periodId: "two" },
  });
});

test("报表披露关联可聚焦的具名数据表，保留精确结余、期间和评分规则", async () => {
  const drill = vi.fn();
  const period = { from: "2026-12-01", to: "2026-12-31" };
  const render = () =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <MonthlyTrend
            id="months"
            currency="CNY"
            months={[
              {
                ...period,
                count: 1,
                incomeMinor: "0",
                expenseMinor: "9007199254740993",
                transferInMinor: "0",
                transferOutMinor: "0",
              },
            ]}
            open={drill}
          />
          <HealthChart id="score" title="财务健康" metrics={[{ label: "储蓄", score: 50, rule: "按储蓄率计分" }]} />
        </MotionProvider>,
      ),
    );
  await render();
  const [trend, score] = host.querySelectorAll<HTMLButtonElement>("button[aria-controls][aria-expanded]");
  expect(trend!.getAttribute("aria-expanded")).toBe("false");
  expect(score!.getAttribute("aria-expanded")).toBe("true");
  expect(document.getElementById(score!.getAttribute("aria-controls")!)?.textContent).toContain("按储蓄率计分");
  await click(trend);
  const panel = document.getElementById(trend!.getAttribute("aria-controls")!)!;
  const region = panel.querySelector<HTMLElement>('[role="region"]')!;
  expect(document.getElementById(region.getAttribute("aria-labelledby")!)?.textContent).toBe("月度趋势数据");
  expect(region.tabIndex).toBe(0);
  region.focus();
  await render();
  expect(document.activeElement).toBe(region);
  expect(panel.hidden).toBe(false);
  await click(button("CNY -90071992547409.93"));
  expect(drill).toHaveBeenCalledWith("2026-12 结余明细", period);
});

test("从固定收支条目保存日历时携带原条目和当前计划修订", async () => {
  harness.recurring = [
    {
      rule: {
        id: "rent",
        planId: "plan",
        title: "房租",
        amountMinor: "1250",
        currency: "CNY",
        startOn: "2026-12-02",
        frequency: "monthly",
      },
      plan: { planId: "plan", revision: "calendar-revision", intent: "paused", state: "paused" },
      periods: [],
    },
  ];
  await act(() => root.render(cycleHost()));
  await click(button("修改日历"));
  const form = host.querySelector<HTMLFormElement>("dialog[open] form")!;
  form.querySelector<HTMLSelectElement>('[name="frequency"]')!.value = "weekly";
  harness.calendarResponseLost = true;
  await click(button("保存日历"));
  expect(host.textContent).toContain("日历保存回执中断");
  harness.calendarResponseLost = false;
  await click(button("保存日历"));
  expect(harness.calls).toHaveLength(2);
  expect(harness.calls[1]).toEqual(harness.calls[0]);
  expect(harness.calls[0]).toMatchObject({
    capability: "ledger.recurring.editCalendar",
    input: {
      bookId: "b1",
      ruleId: "rent",
      expectedPlanRevision: "calendar-revision",
      frequency: "weekly",
      startOn: "2026-12-02",
      intentId: expect.any(String),
    },
  });
  expect(harness.calls[0]?.options).toEqual({ write: true });
  expect(host.textContent).toContain("原计划日历已更新。");
});

test("普通 HTTP 可从固定收支页面提交通用 UUID v4 草稿", async () => {
  vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(0xa5) });
  harness.accountId = "21111111-1111-4111-8111-111111111111";
  await act(() => root.render(cycleHost()));

  await click(button("新建固定收支"));
  const form = host.querySelector<HTMLFormElement>("dialog[open] form")!;
  form.querySelector<HTMLInputElement>('input[name="title"]')!.value = "房租";
  form.querySelector<HTMLInputElement>('input[name="amount"]')!.value = "12.50";
  await click(button("创建暂停计划"));

  expect(harness.calls).toMatchObject([
    {
      capability: "ledger.recurring.create",
      input: {
        bookId: "b1",
        expectedRevision: "r1",
        rule: { id: "a5a5a5a5-a5a5-45a5-a5a5-a5a5a5a5a5a5", title: "房租" },
      },
    },
  ]);
  expect(host.textContent).toContain("固定收支已创建，计划为暂停状态。");
});

test("只读和归档账本能查账户，禁止新增或记账。仅余额布局不拉月报与流水", async () => {
  for (const readOnly of [true, false]) {
    const book = {
      id: "b1",
      name: "个人账本",
      schemaVersion: 1 as const,
      revision: "1",
      status: readOnly ? ("active" as const) : ("archived" as const),
      defaultCurrency: "CNY" as const,
    };
    await act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <Overview book={book} readOnly={readOnly} openResource={vi.fn()} onSection={vi.fn()} onCycle={vi.fn()} />
        </MotionProvider>,
      ),
    );
    expect(button("新增账户")?.disabled).toBe(true);
    expect(button("记一笔")?.disabled).toBe(true);
    expect(button("管理账户")?.disabled).toBe(false);
    expect(host.textContent).toContain("CNY 1,234.50");
    expect(harness.reads).not.toContain("ledger.records.list");
    expect(harness.reads).not.toContain("ledger.reports.query");
    expect(button("调整总览卡片")).toBeUndefined();
  }
});
test("总览按币种精确合计，归档余额计入，默认币种不丢失", () => {
  const accounts = [
    { currency: "CNY", balanceMinor: "9007199254740993", status: "active" },
    { currency: "CNY", balanceMinor: "-612", status: "archived" },
    { currency: "JPY", balanceMinor: "-40", status: "active" },
  ] as const;
  const balances = overviewBalances("TWD", accounts);
  expect([...balances]).toEqual([
    ["TWD", 0n],
    ["CNY", 9007199254740381n],
    ["JPY", -40n],
  ]);
});

test("单月收支直接显示精确金额，点击仍按该月和方向查明细，纯转账不画柱", async () => {
  const drill = vi.fn();
  const period = { from: "2026-12-01", to: "2026-12-21" };
  const render = (expenseMinor: string) =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <MonthlyTrend
            id="months"
            currency="CNY"
            months={[
              { ...period, count: 1, incomeMinor: "0", expenseMinor, transferInMinor: "100", transferOutMinor: "100" },
            ]}
            open={drill}
            compact
          />
        </MotionProvider>,
      ),
    );
  await render("9007199254740993");
  expect(host.querySelector(".ledger-chart")).toBeNull();
  await click(button("支出 CNY 90,071,992,547,409.93"));
  expect(drill).toHaveBeenCalledWith("2026-12 支出明细", { ...period, types: ["expense"] });
  await render("0");
  expect(host.textContent).toContain("仅有转账");
  expect(host.querySelector("button[aria-expanded]")).not.toBeNull();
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
  const order = () =>
    Array.from(document.querySelectorAll(".hu-sortable-item label")).map((label) => label.textContent?.trim());
  expect(order()).toEqual(["本月汇总", "最近流水", "账户余额"]);
  await click(button("上移账户余额"));
  expect(order()).toEqual(["本月汇总", "账户余额", "最近流水"]);
  expect((button("上移本月汇总") as HTMLButtonElement).disabled).toBe(true);
  expect((button("下移最近流水") as HTMLButtonElement).disabled).toBe(true);
});

test("更换文件来源前可以返回核对，取消失败保留预览，重试后才关闭", async () => {
  const onClose = vi.fn();
  await mountWizard(onClose);
  await chooseFile();
  await click(button("预览账单"));
  await settle();
  const choice = () => host.querySelector<HTMLInputElement>('input[aria-label="导入第 3 行"]')!;
  await click(choice());
  await click(button("返回修改文件来源"));
  expect(activePanel()?.getAttribute("data-step")).toBe("source");
  expect(harness.calls.filter(({ capability }) => capability === "ledger.imports.cancel")).toHaveLength(0);
  await click(button("返回核对"));
  expect(choice().checked).toBe(false);
  harness.cancelFailure = true;
  await click(button("取消导入"));
  expect(onClose).not.toHaveBeenCalled();
  expect(host.querySelector("dialog [role=alert]")?.textContent).toContain("暂时无法取消预览");
  expect(activePanel()?.getAttribute("data-step")).toBe("review");
  expect(choice().checked).toBe(false);
  expect((button("确认导入") as HTMLButtonElement).disabled).toBe(false);
  harness.cancelFailure = false;
  await click(button("取消导入"));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(
    harness.calls
      .filter(({ capability }) => capability === "ledger.imports.cancel")
      .map(({ input }) => input.previewId),
  ).toEqual(["p1", "p1"]);
});

test("更换为无法解析的文件后仍可返回核对并提交原账单", async () => {
  const original = preview();
  const third = row("r3", 4, "车票");
  harness.preview = { ...original, rows: [...original.rows, third] };
  await toReview();
  const boxes = () => [...host.querySelectorAll<HTMLInputElement>('input[aria-label^="导入第"]')];
  await click(boxes()[1]);
  await click(button("处理第 2 行"));
  await click(host.querySelector('input[name="skip"]'));
  harness.preview = {
    ...original,
    previewId: "p2",
    rows: [{ ...original.rows[0], state: "skipped" }, original.rows[1], third],
  };
  await click(button("应用处理"));
  expect(boxes().map((box) => box.checked)).toEqual([false, false, true]);

  await click(button("返回修改文件来源"));
  await chooseFile(new File(["不是账单\n无法解析"], "bad.csv", { type: "text/csv" }));
  harness.previewError = new Error("账单缺少必要的列");
  await click(button("更换来源并预览"));
  await act(async () => {
    await vi.waitFor(() =>
      expect(harness.calls.at(-1)).toMatchObject({
        capability: "ledger.imports.preview",
        input: { fileName: "bad.csv" },
      }),
    );
  });
  expect(activePanel()?.getAttribute("data-step")).toBe("source");
  expect(host.querySelector("dialog [role=alert]")?.textContent).toContain("账单缺少必要的列");
  const back = [...host.querySelectorAll("button")].find(
    (node) => node.textContent?.trim() === "返回核对" && !node.closest("[inert]"),
  );
  expect(back).toBeDefined();
  expect(harness.calls.filter(({ capability }) => capability === "ledger.imports.cancel")).toHaveLength(0);

  await click(back);
  expect(activePanel()?.getAttribute("data-step")).toBe("review");
  expect(activePanel()?.textContent).toContain("午餐");
  expect(boxes()[0]?.disabled).toBe(true);
  expect(boxes().map((box) => box.checked)).toEqual([false, false, true]);
  await click(button("确认导入"));
  expect(harness.calls.at(-1)).toMatchObject({
    capability: "ledger.imports.confirm",
    input: { previewId: "p2", selectedRowIds: ["r3"] },
  });
});

test.each([false, true])("新来源解析后才释放原预览并切换核对（释放失败：%s）", async (cancelFailure) => {
  await toReview();
  await click(button("返回修改文件来源"));
  await chooseFile(new File(["日期,金额\n2026-12-01,24"], "new.csv", { type: "text/csv" }));
  harness.preview = { ...preview(), previewId: "p2", rows: [row("r3", 2, "早餐")] };
  harness.cancelFailure = cancelFailure;
  await click(button("更换来源并预览"));
  await act(async () => {
    await vi.waitFor(() =>
      expect(harness.calls.slice(1)).toMatchObject([
        { capability: "ledger.imports.preview", input: { fileName: "new.csv" } },
        { capability: "ledger.imports.cancel", input: { previewId: "p1" } },
      ]),
    );
  });
  expect(activePanel()?.getAttribute("data-step")).toBe("review");
  expect(activePanel()?.textContent).toContain("早餐");
  expect(host.querySelector("dialog [role=alert]")).toBeNull();
  await click(button("确认导入"));
  expect(harness.calls.at(-1)).toMatchObject({
    capability: "ledger.imports.confirm",
    input: { previewId: "p2", selectedRowIds: ["r3"] },
  });
});

test("保存映射并重建核对结果后保留已核对行与手动勾选", async () => {
  const start = preview();
  const b = { ...start.rows[1], sourceAccount: "旧账户", state: "pending" };
  const c = row("r3", 4, "车票");
  harness.preview = { ...start, rows: [start.rows[0], b, c] };
  await toReview();
  const boxes = () => [...host.querySelectorAll<HTMLInputElement>('input[aria-label^="导入第"]')];
  await click(boxes()[2]);
  await click(button("处理第 2 行"));
  await click(host.querySelector('input[name="skip"]'));
  const reviewedA = { ...start.rows[0], state: "skipped" };
  harness.preview = { ...start, previewId: "p2", rows: [reviewedA, b, c] };
  await click(button("应用处理"));
  await click(button("处理第 3 行"));
  await act(() => {
    activePanel()!.querySelector<HTMLSelectElement>('[name="accountId"]')!.value = "a1";
  });
  await click(activePanel()!.querySelector('input[name="remember"]'));
  harness.saved = { preview: { ...start, previewId: "p3", rows: [reviewedA, { ...b, state: "ready" }, c] } };
  await click(button("应用处理"));
  expect(harness.calls.at(-1)).toMatchObject({
    capability: "ledger.mappings.save",
    input: { resolution: { previewId: "p2", rows: [{ rowId: "r2", accountId: "a1" }] } },
  });
  expect(activePanel()?.textContent).toContain("跳过");
  expect(boxes().map((checkbox) => checkbox.checked)).toEqual([false, true, false]);
  expect(harness.calls.filter(({ capability }) => capability === "ledger.imports.cancel")).toHaveLength(0);
});

test("更多筛选回显已填项，关闭、返回流水后仍使用相同的最小单位金额", async () => {
  let saved: RecordFilterDraft | undefined;
  const render = () =>
    act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <RecordsSection
            book={(view as { book: never }).book}
            savedFilters={saved}
            rememberFilters={(draft) => {
              saved = draft;
            }}
            readOnly={false}
            quickEntry={false}
            consumeQuickEntry={() => undefined}
            linkedRecordId={undefined}
            openLinkedRecord={() => undefined}
            closeLinkedRecord={() => undefined}
            openResource={() => undefined}
          />
        </MotionProvider>,
      ),
    );
  await render();
  const trigger = button("更多筛选")!;
  await click(trigger);
  const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
  expect(panel.getAttribute("role")).toBe("dialog");
  const min = panel.querySelector<HTMLInputElement>('input[name="min"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(min, "12.50");
    min.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(trigger.querySelector(".ledger-filter-count")?.textContent).toBe("1");
  await click([...panel.querySelectorAll("button")].find((item) => item.textContent === "完成"));
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
  await act(() => root.render(null));
  await render();
  expect(harness.recordQueries.at(-1)).toMatchObject({ filters: { currency: "CNY", minMinor: "1250" } });
  await click(host.querySelector(".ledger-filter-count")!.closest("button"));
  expect(document.querySelector<HTMLInputElement>('[role="dialog"] input[name="min"]')?.value).toBe("12.50");
  await click(button("清除更多筛选"));
  expect(harness.recordQueries.at(-1)).toMatchObject({ filters: {} });
});

test("窄屏改变类型和金额立即筛选，并用账本唯一币种解释金额", async () => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return new DOMRect(0, 0, this.classList.contains("ledger-content") ? 640 : 0, 0);
  });
  await act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <RecordsSection
          book={(view as { book: never }).book}
          readOnly={false}
          quickEntry={false}
          consumeQuickEntry={() => undefined}
          linkedRecordId={undefined}
          openLinkedRecord={() => undefined}
          closeLinkedRecord={() => undefined}
          openResource={() => undefined}
        />
      </MotionProvider>,
    ),
  );
  await click(button("下一页"));
  await click(host.querySelector('input[aria-label="选择第 1 行"]'));
  await click(button("筛选"));
  const typeTrigger = button("按类型筛选")!;
  await click(typeTrigger);
  const picker = host.querySelector<HTMLElement>('[role="dialog"][aria-label="按类型筛选"]')!;
  await click(
    [...picker.querySelectorAll("label")].find((entry) => entry.textContent?.trim() === "收入")?.querySelector("input"),
  );
  expect(harness.recordQueries.at(-1)).toMatchObject({ page: 1, filters: { types: ["income"] } });
  await click([...picker.querySelectorAll("button")].find((element) => element.textContent === "完成"));
  expect(document.activeElement).toBe(typeTrigger);
  expect(typeTrigger.getAttribute("aria-expanded")).toBe("false");
  const min = host.querySelector<HTMLInputElement>('dialog input[name="min"]')!;
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setValue.call(min, "12.50");
    min.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(harness.recordQueries.at(-1)).toMatchObject({
    page: 1,
    filters: { types: ["income"], currency: "CNY", minMinor: "1250" },
  });
  await act(() => void host.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(host.querySelector<HTMLInputElement>('input[aria-label="选择第 1 行"]')?.checked).toBe(false);
  expect(harness.recordQueries.at(-1)).toMatchObject({ filters: { minMinor: "1250" } });
  await click(button("清除筛选"));
  expect(harness.recordQueries.at(-1)).toMatchObject({ page: 1, filters: {} });
});

test("搜索换请求期间保留同一笔流水的菜单，复制使用最新结果中的流水身份", async () => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return new DOMRect(0, 0, this.classList.contains("ledger-content") ? 920 : 0, 0);
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const mount = () =>
    act(async () =>
      root.render(
        <MotionProvider preference="reduced">
          <RecordsSection
            book={(view as { book: never }).book}
            readOnly={false}
            quickEntry={false}
            consumeQuickEntry={() => undefined}
            linkedRecordId={undefined}
            openLinkedRecord={() => undefined}
            closeLinkedRecord={() => undefined}
            openResource={() => undefined}
          />
        </MotionProvider>,
      ),
    );
  try {
    await mount();
    const search = host.querySelector<HTMLInputElement>('input[aria-label="搜索流水"]')!;
    expect(search).not.toBeNull();
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "午餐");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const trigger = button("午餐的更多操作")!;
    await click(trigger);
    const menu = document.querySelector('[role="menu"][aria-label="午餐的更多操作"]');
    expect(menu).not.toBeNull();

    harness.recordSearchPending = true;
    await act(() => vi.advanceTimersByTimeAsync(220));
    expect(harness.recordQueries.at(-1)).toMatchObject({ filters: { query: "午餐" } });
    expect(button("午餐的更多操作")).toBe(trigger);
    expect(menu?.isConnected).toBe(true);

    harness.recordSearchPending = false;
    const previous = harness.records as { rows: { record: object }[] };
    harness.records = {
      ...previous,
      rows: previous.rows.map((row) => ({ ...row, record: { ...row.record, revision: "最新修订" } })),
    };
    await mount();
    expect(button("午餐的更多操作")).toBe(trigger);
    expect(menu?.isConnected).toBe(true);
    await click(menu?.querySelector('[data-menu-action="clone"]'));
    expect(harness.calls.filter(({ capability }) => capability === "ledger.records.clone")).toMatchObject([
      { input: { recordId: "r1", recordRevision: "最新修订" } },
    ]);
  } finally {
    vi.useRealTimers();
  }
});

test("业务日历逐日使用共享触控区域，翻月与流水选择相互独立", async () => {
  await act(() => root.render(<LedgerCalendar book={(view as { book: never }).book} readOnly={false} />));
  const table = host.querySelector<HTMLElement>('.ledger-calendar-grid [role="region"][tabindex="0"] table')!;
  const dates = () => [...table.querySelectorAll<HTMLButtonElement>("tbody button")];
  const today = table.querySelector<HTMLButtonElement>('button[aria-current="date"]')!;
  expect(today.getAttribute("aria-pressed")).toBe("true");
  expect(table.querySelectorAll("thead th")).toHaveLength(7);
  expect(dates().length).toBeGreaterThanOrEqual(28);
  expect(
    [...dates(), button("上个月"), button("下个月"), button("本月")].every((entry) =>
      entry?.hasAttribute("data-control-hit-box"),
    ),
  ).toBe(true);
  await click(button("下个月"));
  expect(table.querySelector('[aria-current="date"]')).toBeNull();
  const [first, second] = dates();
  expect(first!.getAttribute("aria-pressed")).toBe("true");
  await click(second);
  expect(first!.getAttribute("aria-pressed")).toBe("false");
  expect(second!.getAttribute("aria-pressed")).toBe("true");
  const date = second!.getAttribute("aria-label");
  expect(host.textContent).toContain(`${date} 流水`);
  expect(harness.recordQueries).toContainEqual(
    expect.objectContaining({ filters: expect.objectContaining({ from: date, to: date }) }),
  );
  await click(button("本月"));
  expect(table.querySelector('button[aria-pressed="true"]')?.getAttribute("aria-label")).toBe(
    today.getAttribute("aria-label"),
  );
});

test("打开和关闭明细不会重新渲染其所属报表", async () => {
  let chartParentRenders = 0;
  function ReportFixture() {
    chartParentRenders++;
    const { showDrill, drillDialog } = useRecordDrill((view as { book: never }).book);
    return (
      <>
        <button type="button" onClick={() => showDrill({ title: "支出明细", filters: { types: ["expense"] } })}>
          打开明细
        </button>
        {drillDialog}
      </>
    );
  }
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <ReportFixture />
      </MotionProvider>,
    ),
  );
  await click(button("打开明细"));
  await settle();
  const dialog = host.querySelector("dialog[open]");
  expect(dialog?.querySelector("table")).not.toBeNull();
  expect(dialog?.textContent).toContain("午餐");
  await click(dialog?.querySelector('button[aria-label="关闭"]'));
  await settle();
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(chartParentRenders).toBe(1);
});

test("U07 按业务日截取当月，其他月份包含闰日和跨年边界", () => {
  expect(ledgerMonthRange("2026-12-14")).toEqual({ from: "2026-12-01", to: "2026-12-14" });
  expect(ledgerMonthRange("2026-12-14", "2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
  expect(ledgerMonthRange("2026-12-14", "2025-12")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
});

test("U07 摘要仅在金额改变时位移六像素，立即显示精确终值并支持减少动效", async () => {
  const open = vi.fn();
  const render = (net: string, label: string, reduced = false, balance = "900719925474099301") =>
    act(() =>
      root.render(
        <MotionProvider preference={reduced ? "reduced" : "full"}>
          <LedgerMoneySummary
            label={label}
            currency="CNY"
            balanceMinor={balance}
            incomeMinor="0"
            expenseMinor="120"
            netMinor={net}
            onOpen={open}
          />
        </MotionProvider>,
      ),
    );
  await render("-120", "本月");
  const digits = [...host.querySelectorAll<HTMLElement>(".ledger-digits")];
  expect(digits.map((item) => item.textContent)).toEqual(["9,007,199,254,740,993.01", "0.00", "1.20", "-1.20"]);
  const cancel = vi.fn();
  const animations = digits.map((node) => {
    const animate = vi.fn(() => ({ cancel }));
    Object.defineProperty(node, "animate", { value: animate });
    return animate;
  });
  await render("-1", "2026-11 ");
  expect(animations.map((animate) => animate.mock.calls.length)).toEqual([0, 0, 0, 1]);
  expect(animations[3]).toHaveBeenCalledWith(
    [
      expect.objectContaining({ transform: "translateY(6px)" }),
      expect.objectContaining({ transform: "translateY(0)" }),
    ],
    expect.anything(),
  );
  expect(digits[3]?.textContent).toBe("-0.01");
  const action = host.querySelector<HTMLButtonElement>('[data-summary="net"] button')!;
  expect(action.type).toBe("button");
  expect(action.getAttribute("aria-label")).toBe("2026-11 结余 CNY -0.01，查看流水");
  await click(action);
  expect(open).toHaveBeenCalledWith("net");
  await render("0", "本月", true);
  expect(cancel).toHaveBeenCalledOnce();
  expect(digits[3]?.textContent).toBe("0.00");
  await render("0", "本月");
  expect(action.getAttribute("aria-label")).toBe("本月结余 CNY 0.00，查看流水");
  expect(animations[3]).toHaveBeenCalledOnce();
  await render("0", "本月", false, "900719925474099302");
  expect(digits[0]?.textContent).toBe("9,007,199,254,740,993.02");
  expect(animations.map((animate) => animate.mock.calls.length)).toEqual([1, 0, 0, 1]);
});

test("U07 跨币种转账两端分别保留零位和三位小数以及方向", async () => {
  const record = {
    id: "transfer-1",
    bookId: "b1",
    revision: "1",
    type: "transfer" as const,
    fromAccountId: "a1",
    toAccountId: "a2",
    fromCurrency: "JPY" as const,
    fromAmountMinor: "123456",
    toCurrency: "KWD" as const,
    toAmountMinor: "1234001",
    occurredAt: "2026-12-01T00:00:00Z",
    tagIds: [],
    attachmentIds: [],
    categoryId: null,
    payee: null,
    memo: null,
  };
  await act(() => root.render(<RecordAmount record={record} />));
  expect(host.textContent).toBe("JPY -123,456 → KWD +1,234.001");
});

test("closed advanced record filters do not enumerate the dictionary; opening shows the current choices", async () => {
  const previous = harness.recordDictionary;
  const source: DictionaryItem[] = [{ id: "c1", bookId: "b1", kind: "category", name: "餐饮", status: "active" }];
  const reads: number[] = [];
  harness.recordDictionary = new Proxy(source, {
    get(target, key, receiver) {
      if (typeof key === "string" && /^(0|[1-9][0-9]*)$/.test(key)) reads.push(Number(key));
      return Reflect.get(target, key, receiver);
    },
  });
  try {
    await act(() =>
      root.render(
        <MotionProvider preference="reduced">
          <RecordsSection
            book={(view as { book: never }).book}
            readOnly={false}
            quickEntry={false}
            consumeQuickEntry={() => undefined}
            linkedRecordId={undefined}
            openLinkedRecord={() => undefined}
            closeLinkedRecord={() => undefined}
            openResource={() => undefined}
          />
        </MotionProvider>,
      ),
    );
    expect(reads).toEqual([]);
    const commandsBeforeOpen = harness.calls.length;
    source.push({ id: "t1", bookId: "b1", kind: "tag", name: "旅行", status: "active" });
    const trigger = button("更多筛选")!;
    await click(trigger);
    const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
    const choices = (name: string) => {
      const field = [...panel.querySelectorAll("select")].find((candidate) => candidate.name === name);
      if (!field) throw new Error("missing filter " + name);
      return Array.from(field.options, (item) => item.textContent);
    };
    expect(choices("categoryId")).toContain("餐饮");
    expect(choices("tagId")).toContain("旅行");
    expect(choices("toAccountId")).toContain("现金");
    expect(new Set(reads)).toEqual(new Set([0, 1]));
    await click([...panel.querySelectorAll("button")].find((item) => item.textContent === "完成"));
    expect(document.activeElement).toBe(trigger);
    expect(harness.calls.slice(commandsBeforeOpen)).toEqual([]);
  } finally {
    harness.recordDictionary = previous;
  }
});

test("上千行预览按虚拟窗口渲染，确认包含窗口外的选中行且排除待处理行", async () => {
  const rows = Array.from({ length: 1000 }, (_, i) => row("row-" + i, i + 2, "账单" + i));
  harness.preview = {
    ...preview(),
    rows: [...rows, { ...row("pending", 1002, "待核对"), state: "pending" }],
    counts: { ...preview().counts, ready: 1000, pending: 1 },
  };
  await toReview();
  const table = activePanel()?.querySelector('[data-virtual="true"] table');
  expect(table?.getAttribute("aria-rowcount")).toBe("1002");
  expect(table?.querySelectorAll('input[type="checkbox"]').length).toBeLessThan(100);
  await click(button("确认导入"));
  await vi.waitFor(() =>
    expect(harness.calls.at(-1)).toMatchObject({
      capability: "ledger.imports.confirm",
      input: { selectedRowIds: rows.map(({ rowId }) => rowId) },
    }),
  );
});
test("总览三项都为空时保留一条指引和三种操作", async () => {
  const onSection = vi.fn(),
    onCycle = vi.fn();
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <Overview
          book={{
            id: "b1",
            name: "个人账本",
            status: "active",
            defaultCurrency: "CNY",
            revision: "1",
            schemaVersion: 1,
          }}
          readOnly={false}
          openResource={vi.fn()}
          onSection={onSection}
          onCycle={onCycle}
        />
      </MotionProvider>,
    ),
  );
  const guide = host.querySelector('[aria-label="预算与期次指引"]');
  for (const label of ["查看本月预算", "查看固定收支", "查看贷款补记"]) {
    expect(guide?.contains(button(label)!)).toBe(true);
    await click(button(label));
  }
  expect(onSection).toHaveBeenCalledWith("budgets");
  expect(onCycle.mock.calls).toEqual([["fixed"], ["loan"]]);
});

test("预算标签指向原生控件，币种切换复用同一期间的完整汇总", async () => {
  const { LedgerBudgets } = await import("../src/ui/Budgets.js");
  await act(() =>
    root.render(
      <MotionProvider preference="reduced">
        <LedgerBudgets
          book={{
            id: "b1",
            name: "个人账本",
            status: "active",
            defaultCurrency: "CNY",
            revision: "1",
            schemaVersion: 1,
          }}
          readOnly={false}
          openResource={vi.fn()}
        />
      </MotionProvider>,
    ),
  );
  const labels = [...host.querySelectorAll<HTMLLabelElement>('form[aria-label="筛选预算"] label')];
  expect(labels.map((label) => label.textContent)).toEqual(["预算年份", "预算月份", "预算币种"]);
  expect(new Set(labels.map((label) => label.control?.id)).size).toBe(3);
  for (const label of labels) expect(label.control).not.toBeNull();
  const currency = labels[2]!.control as HTMLSelectElement;
  expect(host.textContent).toContain("CNY 2.00");
  await act(async () => {
    currency.value = "USD";
    currency.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const totals = host.querySelector(".ledger-budget-totals");
  expect(totals?.textContent).not.toContain("CNY");
  expect(totals?.textContent).toContain("USD 2.00");
  expect(harness.budgetQueries.length).toBeGreaterThan(0);
  for (const input of harness.budgetQueries) expect(input).toEqual({ bookId: "b1", year: "2026", month: "12" });
});
