// @vitest-environment jsdom
import { parseDateTime } from "@internationalized/date";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  CalendarDateField,
  CalendarDateRangeField,
  ClockField,
  DateTimeField,
  type DateRange,
} from "../src/components/DateFields.js";
import { Dialog } from "../src/components/Dialog.js";
import { MonthCalendar } from "../src/month-calendar.js";
import { deferredUi } from "../src/components/deferred-ui.js";
import { ScheduledInstantField } from "../src/components/ScheduleSummary.js";
import {
  readHostDate,
  readHostDateTime,
  resolveWallTime,
  writeHostDateTime,
  type HostDateTime,
} from "../src/components/date-values.js";
import { HostDateField } from "../src/components/host-ui.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const taipei = "Asia/Taipei";
const newYork = "America/New_York";
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.documentElement.lang = "zh-CN";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function segment(part: string) {
  return container.querySelector<HTMLElement>(`[data-segment="${part}"]`)!;
}

async function typePart(part: string, value: string) {
  await act(() => segment(part).focus());
  for (const digit of value) {
    await act(() => {
      segment(part).dispatchEvent(
        new InputEvent("beforeinput", { inputType: "insertText", data: digit, bubbles: true, cancelable: true }),
      );
    });
  }
}

async function press(element: HTMLElement, key: string) {
  await act(() => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

function dispatchTransition(element: HTMLElement, type: string, propertyName: string) {
  const event = new Event(type, { bubbles: true, composed: true });
  Object.defineProperty(event, "propertyName", { value: propertyName });
  element.dispatchEvent(event);
}

test("F10：移除正在过渡的子树主动释放 React Aria 的监听器", async () => {
  const wrapper = document.createElement("div");
  const indicator = document.createElement("span");
  wrapper.append(indicator);
  container.append(wrapper);
  const add = vi.spyOn(indicator, "addEventListener");
  const remove = vi.spyOn(indicator, "removeEventListener");
  try {
    dispatchTransition(indicator, "transitionrun", "transform");
    expect(add.mock.calls.some(([type]) => type === "transitioncancel")).toBe(true);
    wrapper.remove();
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith("transitioncancel", expect.any(Function)));
  } finally {
    // Clear the synthetic transition even when testing the unpatched package.
    container.append(wrapper);
    dispatchTransition(indicator, "transitionend", "transform");
    wrapper.remove();
  }
});

test("F10：React Aria 处理同一元素的全部属性取消", () => {
  const button = document.createElement("button");
  container.append(button);
  const remove = vi.spyOn(button, "removeEventListener");
  try {
    dispatchTransition(button, "transitionrun", "color");
    dispatchTransition(button, "transitionrun", "background-color");
    dispatchTransition(button, "transitioncancel", "color");
    expect(remove).not.toHaveBeenCalled();
    dispatchTransition(button, "transitioncancel", "background-color");
    expect(remove).toHaveBeenCalledExactlyOnceWith("transitioncancel", expect.any(Function));
  } finally {
    dispatchTransition(button, "transitionend", "color");
    dispatchTransition(button, "transitionend", "background-color");
    button.remove();
  }
});

test("日期、带精度的 UTC 时刻及带时区的壁钟时间往返", () => {
  expect(readHostDate("2028-02-29")?.toString()).toBe("2028-02-29");
  expect(readHostDate(null)).toBeNull();

  const instant = HostDateField.parse({ kind: "instant", value: "2026-11-24T01:30:10.456Z" }) as HostDateTime;
  const { wall } = readHostDateTime(instant, taipei);
  expect(wall?.hour).toBe(9);
  expect(wall?.second).toBe(10);
  expect(wall?.millisecond).toBe(456);
  expect(writeHostDateTime(instant, wall, taipei)).toEqual(instant);

  const local: HostDateTime = { kind: "local-date-time", zone: taipei, value: { local: "2026-11-24T09:30" } };
  expect(writeHostDateTime(local, readHostDateTime(local, taipei).wall, taipei)).toEqual(local);
  expect(writeHostDateTime(local, null, taipei)).toEqual({ ...local, value: null });
});

test("夏令时重叠的两次时刻有不同偏移，缺口不能提交", () => {
  const overlap = parseDateTime("2026-11-01T01:30");
  const gap = parseDateTime("2026-03-08T02:30");
  expect(resolveWallTime(gap, newYork)).toEqual({ kind: "gap" });
  expect(resolveWallTime(gap, taipei).kind).toBe("unique");
  const field: HostDateTime = { kind: "instant", value: null };
  expect(writeHostDateTime(field, gap, newYork, "later")).toBeUndefined();
  expect(writeHostDateTime(field, overlap, newYork)).toBeUndefined();
  for (const [occurrence, value] of [
    ["earlier", "2026-11-01T05:30:00.000Z"],
    ["later", "2026-11-01T06:30:00.000Z"],
  ] as const) {
    const instant = writeHostDateTime(field, overlap, newYork, occurrence)!;
    expect(instant).toEqual({ kind: "instant", value });
    expect(readHostDateTime(instant, newYork).occurrence).toBe(occurrence);
    const local = {
      kind: "local-date-time",
      zone: newYork,
      value: { local: "2026-11-01T01:30", disambiguation: occurrence },
    } as const;
    expect(writeHostDateTime(local, readHostDateTime(local, newYork).wall, newYork, occurrence)).toEqual(local);
    expect(writeHostDateTime({ ...local, value: null }, overlap, newYork, occurrence)).toEqual({
      ...local,
      value: { ...local.value, local: "2026-11-01T01:30:00" },
    });
  }
});

test("中文日期按年、月、日排列，键入与方向键更新 FormData", async () => {
  const changed = vi.fn();
  await act(() =>
    root.render(
      <form>
        <CalendarDateField label="日期" name="day" defaultValue="2026-12-01" onChange={changed} />
      </form>,
    ),
  );
  const parts = [...container.querySelectorAll("[data-segment]")]
    .map((part) => part.getAttribute("data-segment"))
    .filter((part) => part !== "literal");
  expect(parts).toEqual(["year", "month", "day"]);
  const literals = [...container.querySelectorAll<HTMLElement>('[data-segment="literal"]')];
  expect(literals.length).toBeGreaterThan(0);
  for (const literal of literals) {
    expect(literal.textContent).not.toBe("");
    expect(literal.getAttribute("aria-hidden")).toBe("true");
    expect(literal.tabIndex).toBe(-1);
  }

  await typePart("day", "17");
  expect(changed).toHaveBeenLastCalledWith("2026-12-17");
  await press(segment("day"), "ArrowUp");
  expect(changed).toHaveBeenLastCalledWith("2026-12-18");
  expect(new FormData(container.querySelector("form")!).get("day")).toBe("2026-12-18");
  await act(() => container.querySelector<HTMLButtonElement>('button[aria-label="清除日期"]')!.click());
  expect(new FormData(container.querySelector("form")!).get("day")).toBe("");
});

test.each(["readOnly", "disabled"] as const)(
  "B13 %s 冻结已打开的日期、区间、时刻与排程，恢复后不重开",
  async (lock) => {
    for (const kind of ["date", "range", "clock", "instant"]) {
      const changed = vi.fn();
      const show = (locked: boolean) => {
        const props = { label: "排程", onChange: changed, [lock]: locked };
        return act(() =>
          root.render(
            kind === "date" ? (
              <CalendarDateField {...props} defaultValue="2026-12-17" />
            ) : kind === "range" ? (
              <CalendarDateRangeField
                {...props}
                value={{ from: "2026-12-17", to: "2026-12-21" }}
                presets={[{ label: "指定日期", value: { from: "2026-12-18", to: "2026-12-19" } }]}
              />
            ) : kind === "clock" ? (
              <ClockField {...props} value="09:30" />
            ) : (
              <DateTimeField
                {...props}
                timeZone={taipei}
                field={{ kind: "instant", value: "2026-12-17T01:30:00.000Z" }}
              />
            ),
          ),
        );
      };
      const trigger = () => container.querySelector<HTMLButtonElement>('button[aria-label="选择排程"]')!;
      const popup = () => document.querySelector<HTMLElement>(".hu-date-popover");
      const part = kind === "date" || kind === "range" ? "day" : "minute";
      const value = () => segment(part).getAttribute("aria-valuenow");
      await show(false);
      const original = value();
      expect(original).toBe(part === "day" ? "17" : "30");
      await act(() => trigger().click());
      expect(popup()).toBeTruthy();
      const action = popup()!.querySelector<HTMLElement>(
        kind === "range"
          ? ".hu-date-presets button"
          : kind === "date"
            ? ".hu-date-actions button:last-child"
            : 'input[type="range"]',
      )!;
      expect(action).toBeTruthy();
      await show(true);
      if (part === "minute") await press(action, "ArrowRight");
      else await act(() => action.click());
      expect(popup(), kind).toBeNull();
      await typePart(part, "19");
      await press(segment(part), "ArrowUp");
      await act(() => trigger().click());
      expect(changed, kind).not.toHaveBeenCalled();
      expect(value(), kind).toBe(original);
      expect(popup(), kind).toBeNull();
      await show(false);
      expect(popup(), kind).toBeNull();
      expect(value(), kind).toBe(original);
      await act(() => segment(part).focus());
      await press(segment(part), "ArrowUp");
      expect(changed, kind).toHaveBeenCalledOnce();
    }
  },
);

test("B13 外部属性按钮打开的日历在撤权时通知原入口关闭，重新授权不自动打开", async () => {
  const close = vi.fn();
  function Property({ writable }: { writable: boolean }) {
    const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
    const [open, setOpen] = useState(false);
    return (
      <>
        <button ref={setAnchor} onClick={() => setOpen(true)}>
          修改日期属性
        </button>
        <CalendarDateField
          label="截止"
          value="2026-12-17"
          readOnly={!writable}
          calendar={{
            anchor,
            open,
            onOpenChange(next) {
              close(next);
              setOpen(next);
            },
          }}
        />
      </>
    );
  }
  await act(() => root.render(<Property writable />));
  await act(() => container.querySelector("button")!.click());
  expect(document.querySelector(".hu-date-popover")).toBeTruthy();
  await act(() => root.render(<Property writable={false} />));
  expect(close.mock.calls).toEqual([[false]]);
  expect(document.querySelector(".hu-date-popover")).toBeNull();
  await act(() => root.render(<Property writable />));
  expect(document.querySelector(".hu-date-popover")).toBeNull();
});

test("提交时本地时刻缺口不会把上一次有效值当成当前输入", async () => {
  const initial: HostDateTime = { kind: "instant", value: "2026-03-08T06:30:00.000Z" };
  const updated = vi.fn();
  const submitted = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
  await act(() =>
    root.render(
      <form onSubmit={submitted}>
        <DateTimeField label="排程" field={initial} timeZone={newYork} onChange={updated} />
        <button type="submit">保存</button>
      </form>,
    ),
  );
  const form = container.querySelector("form")!;
  expect(form.checkValidity()).toBe(true);
  await press(segment("hour"), "ArrowUp");
  await act(async () => form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
  expect(form.querySelector('[role="alert"]')?.textContent).toContain("此时区没有这个时间");
  expect(submitted).not.toHaveBeenCalled();
  const nativeField = form.querySelector<HTMLInputElement>("input[hidden]")!;
  expect(nativeField.validity.valid).toBe(false);
  expect(updated).not.toHaveBeenCalled();
});

test("先聚焦对话框的日期编辑段，取消时回到打开按钮", async () => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  function FollowUp() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          安排跟进
        </button>
        <Dialog title="一次性跟进" open={open} onClose={() => setOpen(false)}>
          <form>
            <DateTimeField
              label="跟进时间"
              field={{ kind: "instant", value: null }}
              timeZone={newYork}
              onChange={() => undefined}
            />
            <input aria-label="备注" />
          </form>
        </Dialog>
      </>
    );
  }
  await act(() => root.render(<FollowUp />));
  const trigger = container.querySelector("button")!;
  await act(() => {
    trigger.focus();
    trigger.click();
  });
  expect(document.activeElement).toBe(segment("year"));
  await act(() =>
    container.querySelector("dialog")!.dispatchEvent(new Event("cancel", { bubbles: true, cancelable: true })),
  );
  expect(document.activeElement).toBe(trigger);
});

test("排期缺少有效的库区时不能编辑，损坏的时刻可重新填写", async () => {
  const changed = vi.fn();
  await act(() =>
    root.render(<DateTimeField label="排程" field={{ kind: "instant", value: null }} onChange={changed} />),
  );
  expect(container.textContent).toContain("时间暂不可用");
  expect(container.querySelector<HTMLButtonElement>("[data-date-trigger]")!.disabled).toBe(true);
  await act(() =>
    root.render(<ScheduledInstantField label="排程" value={null} timeZone={taipei} onChange={changed} />),
  );
  expect(container.querySelector('[data-testid="schedule-summary"]')?.textContent).toBe("未设置");
  await act(() =>
    root.render(<ScheduledInstantField label="排程" value="bad-date" timeZone={taipei} onChange={changed} />),
  );
  expect(container.textContent).toContain("时间暂不可用");
  expect(container.querySelector<HTMLButtonElement>("[data-date-trigger]")!.disabled).toBe(false);
  expect(changed).not.toHaveBeenCalled();
});

test("英文设备切换库区时重算分段和唯一摘要，保留原时刻", async () => {
  document.documentElement.lang = "en-US";
  const instant = "2026-12-18T01:00:00.000Z";
  const changed = vi.fn();
  function Reminder({ zone }: { zone: string | null }) {
    return <ScheduledInstantField label="提醒时间" value={instant} timeZone={zone} onChange={changed} />;
  }

  await act(() => root.render(<Reminder zone={taipei} />));
  const summary = container.querySelector('[data-testid="schedule-summary"]')!;
  expect(segment("hour").getAttribute("aria-valuenow")).toBe("9");
  expect(summary.textContent).toBe("一次性 · 2026年12月18日 09:00");
  expect(container.textContent).not.toMatch(/Asia|UTC|GMT|AM|PM|下次触发/);

  await act(() => root.render(<Reminder zone={null} />));
  expect(segment("hour").getAttribute("aria-valuenow")).toBe("9");
  expect(container.querySelector('[data-testid="schedule-summary"]')).toBeNull();
  expect(container.textContent).toContain("时间暂不可用");
  await act(() => root.render(<Reminder zone="Invalid/Zone" />));
  expect(segment("hour").getAttribute("aria-valuenow")).toBe("9");
  expect(container.querySelector<HTMLButtonElement>("[data-date-trigger]")!.disabled).toBe(true);

  await act(() => root.render(<Reminder zone={newYork} />));
  expect(segment("hour").getAttribute("aria-valuenow")).toBe("20");
  expect(segment("day").getAttribute("aria-valuenow")).toBe("17");
  expect(container.querySelector('[data-testid="schedule-summary"]')?.textContent).toBe(
    "一次性 · 2026年12月17日 20:00",
  );
  expect(container.textContent).not.toMatch(/America|UTC|GMT|AM|PM/);
  expect(changed).not.toHaveBeenCalled();
});

test("区间组件保留两个日期，方向键编辑结束日期", async () => {
  const changed = vi.fn();
  function Range() {
    const [value, setValue] = useState<DateRange | null>({ from: "2026-12-16", to: "2026-12-18" });
    return (
      <CalendarDateRangeField
        label="账本期间"
        value={value}
        onChange={(next) => {
          setValue(next);
          changed(next);
        }}
      />
    );
  }

  await act(() => root.render(<Range />));
  const days = container.querySelectorAll<HTMLElement>('[data-segment="day"]');
  expect([...days].map((day) => day.getAttribute("aria-valuenow"))).toEqual(["16", "18"]);
  await act(() => days[1]!.focus());
  await press(days[1]!, "ArrowUp");
  expect(changed).toHaveBeenLastCalledWith({ from: "2026-12-16", to: "2026-12-19" });
});

test("日记月历在六周网格内跨行移动焦点，翻月和今天留在滚动区外", async () => {
  const change = vi.fn();
  await act(() =>
    root.render(
      <MonthCalendar
        language="zh-CN"
        value="2026-08-30"
        today="2026-08-31"
        availableDates={new Set(["2026-08-30"])}
        onChange={change}
      />,
    ),
  );
  const grid = container.querySelector<HTMLElement>('.hu-calendar-scroll > [role="grid"]')!;
  const active = () => grid.querySelector<HTMLButtonElement>('button[tabindex="0"]')!;
  expect(grid.querySelectorAll("tbody tr")).toHaveLength(6);
  expect(grid.querySelectorAll("button[data-date]")).toHaveLength(31);
  expect(active().dataset.hasNote).toBe("true");
  const controls = [...container.querySelectorAll<HTMLButtonElement>("button:not([data-date])")];
  expect(controls.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual([
    "上个月",
    "下个月",
    "今天",
  ]);
  expect(
    controls.every((button) => button.hasAttribute("data-control-hit-box") && !button.closest(".hu-calendar-scroll")),
  ).toBe(true);
  await act(() => active().focus());
  await press(active(), "ArrowRight");
  expect(active().dataset.date).toBe("2026-08-31");
  expect(document.activeElement).toBe(active());
  expect(active().getAttribute("aria-current")).toBe("date");
  await act(() => controls[1]!.click());
  expect(active().dataset.date).toBe("2026-09-30");
  expect(change).not.toHaveBeenCalled();
  await act(() => controls[2]!.click());
  expect(change).toHaveBeenCalledExactlyOnceWith("2026-08-31");
});

test.each([
  ["2026-12-16", ["2026-12", "2027-01"]],
  ["2027-01-10", ["2027-01", "2027-02"]],
  ["2026-02-03", ["2026-02", "2026-03"]],
])("双月区间日历从 %s 起两个月网格各自日期完整且不重复", async (from, months) => {
  await act(() =>
    root.render(<CalendarDateRangeField label="账本期间" value={{ from, to: from }} onChange={() => undefined} />),
  );
  await act(() => {
    const trigger = container.querySelector<HTMLButtonElement>("[data-date-trigger]")!;
    trigger.focus();
    trigger.click();
  });
  const grids = [...document.querySelectorAll<HTMLElement>(".hu-date-months .hu-date-grid")];
  expect(grids).toHaveLength(2);
  expect(document.querySelectorAll(".hu-date-months > section > .hu-calendar-scroll")).toHaveLength(2);
  grids.forEach((grid, index) => {
    expect(grid.parentElement?.matches(".hu-calendar-scroll")).toBe(true);
    expect(grid.parentElement?.querySelector("header")).toBeNull();
    const dates = [...grid.querySelectorAll<HTMLElement>(".hu-date-day:not([data-outside-month])")].map((cell) =>
      cell.getAttribute("data-calendar-date")!,
    );
    const [year, month] = months[index]!.split("-").map(Number) as [number, number];
    const expected = Array.from(
      { length: new Date(Date.UTC(year, month, 0)).getUTCDate() },
      (_, day) => `${months[index]}-${String(day + 1).padStart(2, "0")}`,
    );
    expect(dates).toEqual(expected);
    // 行数等于该月实际跨越的周数（周一起始），没有多余的周行。
    const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    expect(grid.querySelectorAll("tbody tr")).toHaveLength(Math.ceil((offset + expected.length) / 7));
  });
});

test("可清除的区间日历通过弹层清除值并关闭", async () => {
  const changed = vi.fn();
  await act(() =>
    root.render(
      <CalendarDateRangeField label="账本期间" value={{ from: "2026-12-01", to: "2026-12-16" }} onChange={changed} />,
    ),
  );
  await act(() => container.querySelector<HTMLButtonElement>("[data-date-trigger]")!.click());
  const clear = [...document.querySelectorAll<HTMLButtonElement>(".hu-date-actions button")].find(
    (button) => button.textContent === "清除",
  );
  expect(clear).toBeDefined();
  await act(() => clear!.click());
  expect(changed).toHaveBeenCalledWith(null);
  expect(document.querySelector(".hu-date-popover")).toBeNull();
});

test("原生对话框内的月历通过键盘选日，Esc 恢复日期按钮焦点", async () => {
  const changed = vi.fn();
  await act(() =>
    root.render(
      <dialog open>
        <CalendarDateField label="日期" defaultValue="2026-12-17" onChange={changed} />
      </dialog>,
    ),
  );
  const host = container.querySelector("dialog")!;
  const trigger = host.querySelector<HTMLButtonElement>("[data-date-trigger]")!;
  await act(() => {
    trigger.focus();
    trigger.click();
  });
  const popup = host.querySelector<HTMLElement>('[role="dialog"]')!;
  expect(popup.getAttribute("aria-label")).toBe("选择日期");
  expect(popup.querySelectorAll('[role="grid"]')).toHaveLength(1);
  expect(popup.querySelector(".hu-calendar-scroll > .hu-date-grid")).not.toBeNull();
  expect(trigger.hasAttribute("data-control-hit-box")).toBe(true);
  expect(
    host.querySelectorAll(
      ".hu-date-icon:not([data-control-hit-box]), .hu-date-actions button:not([data-control-hit-box])",
    ),
  ).toHaveLength(0);
  expect(popup.querySelector(".hu-date-navigation h2")).toBeNull();
  expect(popup.querySelector<HTMLSelectElement>(".hu-date-navigation select")?.selectedOptions[0]?.textContent).toBe(
    "2026年12月",
  );
  const activeDay = popup.querySelector<HTMLElement>(".hu-date-day[data-focused]")!;
  await press(activeDay, "ArrowRight");
  const nextDay = popup.querySelector<HTMLElement>(".hu-date-day[data-focused]")!;
  expect(nextDay.getAttribute("data-calendar-date")).toBe("2026-12-18");
  await press(nextDay, "Escape");
  expect(host.querySelector('[role="dialog"]')).toBeNull();
  expect(host.querySelector(".hu-anchored-popover")).toBeNull();
  expect(host.open).toBe(true);
  await act(async () => {
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
  });
});

test("退出动画内键盘录入闰日后重开月历，显示已提交的二月并恢复焦点", async () => {
  document.documentElement.lang = "en-US";
  const changed = vi.fn();
  function DueDate() {
    const [value, setValue] = useState<string | null>("2027-12-01");
    return (
      <CalendarDateField
        label="截止日期"
        value={value}
        onChange={(next) => {
          setValue(next);
          changed(next);
        }}
      />
    );
  }
  await act(() =>
    root.render(
      <dialog open>
        <DueDate />
      </dialog>,
    ),
  );
  const trigger = container.querySelector<HTMLButtonElement>("[data-date-trigger]")!;
  await act(() => trigger.click());
  const layer = container.querySelector<HTMLElement>(".hu-anchored-popover")!;
  let finishExit!: () => void;
  const exit = new Promise<void>((resolve) => {
    finishExit = resolve;
  });
  Object.defineProperty(layer, "getAnimations", { value: () => [{ finished: exit }] });
  try {
    await press(layer, "Escape");
    expect(layer.hasAttribute("data-closing")).toBe(true);
    expect(document.activeElement).toBe(trigger);
    await typePart("year", "2028");
    await typePart("month", "02");
    await typePart("day", "29");
    await act(() => segment("day").blur());
    expect(changed).toHaveBeenLastCalledWith("2028-02-29");
    await act(() => trigger.click());
    const selected = layer.querySelector('[role="gridcell"][aria-selected="true"]');
    expect(selected?.querySelector("[data-calendar-date]")?.getAttribute("data-calendar-date")).toBe("2028-02-29");
    await press(layer, "Escape");
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => finishExit());
  }
});

test.each(["date", "instant"] as const)("%s 日历从属性按钮打开并在 Esc 后回到该按钮", async (kind) => {
  const closed = vi.fn();
  function Harness() {
    const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
    const [open, setOpen] = useState(false);
    const [external, setExternal] = useState(false);
    const calendar = external
      ? {
          anchor,
          open,
          onOpenChange: setOpen,
          onClosed: () => {
            closed();
            setExternal(false);
          },
        }
      : undefined;
    return (
      <>
        <button
          ref={setAnchor}
          type="button"
          onClick={() => {
            setExternal(true);
            setOpen(true);
          }}
        >
          修改日期属性
        </button>
        {kind === "date" ? (
          <CalendarDateField label="截止" value="2026-12-17" calendar={calendar} />
        ) : (
          <DateTimeField
            label="可做时间"
            timeZone={taipei}
            field={{ kind: "instant", value: "2026-12-17T02:30:00Z" }}
            onChange={() => undefined}
            calendar={calendar}
          />
        )}
      </>
    );
  }
  await act(() => root.render(<Harness />));
  const anchor = container.querySelector("button")!;
  await act(() => {
    anchor.focus();
    anchor.click();
  });
  const popup = document.querySelector<HTMLElement>(".hu-date-popover")!;
  expect(document.querySelectorAll(".hu-date-popover")).toHaveLength(1);
  expect(popup.querySelector("[role=grid]")).toBeTruthy();
  await press(popup.querySelector<HTMLElement>(".hu-date-day[data-focused]")!, "Escape");
  expect(document.querySelector(".hu-date-popover")).toBeNull();
  expect(document.activeElement).toBe(anchor);
  expect(closed).toHaveBeenCalledTimes(1);
  const internal = container.querySelector<HTMLButtonElement>("[data-date-trigger]")!;
  await act(() => {
    internal.focus();
    internal.click();
  });
  const reopened = document.querySelector<HTMLElement>(".hu-date-popover")!;
  await press(reopened, "Escape");
  expect(document.activeElement).toBe(internal);
});

test("B2 实时时刻的空闲大读数保留两位小时，但仍使用原可编辑的无障碍段", async () => {
  const changed = vi.fn();
  await act(() => root.render(<ClockField label="执行时间" value="07:15" onChange={changed} />));
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="选择执行时间"]')!;
  await act(() => trigger.click());
  const readout = document.querySelector<HTMLElement>(".hu-arc-readout")!;
  const hour = readout.querySelector<HTMLElement>('[data-segment="hour"]')!;
  const minute = readout.querySelector<HTMLElement>('[data-segment="minute"]')!;
  expect(hour.textContent).toBe("07");
  expect(minute.textContent).toBe("15");
  expect(hour.getAttribute("aria-valuenow")).toBe("7");
  await act(() => hour.focus());
  expect(document.activeElement).toBe(hour);
  await press(hour, "ArrowUp");
  expect(changed).toHaveBeenLastCalledWith("08:15");
});

test("时刻滑尺支持吸附、逐分钟编辑和整天的边界，关闭后焦点返回", async () => {
  function Clock() {
    const [value, setValue] = useState<string | null>("07:15");
    return <ClockField label="执行时间" value={value} onChange={setValue} />;
  }
  await act(() => root.render(<Clock />));
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="选择执行时间"]')!;
  await act(() => trigger.click());
  const range = document.querySelector<HTMLInputElement>('input[type="range"]')!;
  expect([range.min, range.max]).toEqual(["0", "1439"]);
  const slide = (minute: number) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(range, String(minute));
      range.dispatchEvent(new Event("input", { bubbles: true }));
    });
  await slide(383);
  expect(range.getAttribute("aria-valuetext")).toBe("06:25");
  await act(() => document.querySelector<HTMLButtonElement>('[role="switch"]')!.click());
  await slide(383);
  expect(range.getAttribute("aria-valuetext")).toBe("06:23");
  await press(range, "ArrowRight");
  expect(segment("minute").getAttribute("aria-valuenow")).toBe("24");
  await press(range, "End");
  await press(range, "ArrowUp");
  expect(range.getAttribute("aria-valuetext")).toBe("23:59");
  await press(range, "Home");
  await press(range, "ArrowLeft");
  expect(range.getAttribute("aria-valuetext")).toBe("00:00");
  await press(range, "Escape");
  expect(document.activeElement).toBe(trigger);
});

test("日历滑尺通过已有时区校验处理夏令时缺口，修正后只写入有效时刻", async () => {
  const changed = vi.fn();
  await act(() =>
    root.render(
      <DateTimeField
        label="排程"
        timeZone={newYork}
        field={{ kind: "instant", value: "2026-03-08T06:30:00.000Z" }}
        onChange={changed}
      />,
    ),
  );
  await act(() => container.querySelector<HTMLButtonElement>("[data-date-trigger]")!.click());
  const range = document.querySelector<HTMLInputElement>('input[type="range"]')!;
  await press(range, "PageUp");
  expect(range.getAttribute("aria-valuetext")).toBe("02:30");
  expect(changed).not.toHaveBeenCalled();
  expect(document.querySelector(".hu-date-popup")?.textContent).toContain("此时区没有这个时间");
  await press(range, "PageUp");
  expect(changed).toHaveBeenCalledExactlyOnceWith({ kind: "instant", value: "2026-03-08T07:30:00.000Z" });
});

test("重复时刻在弹层选择较早或较晚，写回消歧选项且不暴露偏移", async () => {
  const changed = vi.fn();
  function Picker() {
    const [field, setField] = useState<HostDateTime>({
      kind: "local-date-time",
      zone: newYork,
      value: { local: "2026-11-01T00:30" },
    });
    return (
      <DateTimeField
        label="排程"
        field={field}
        onChange={(next) => {
          setField(next);
          changed(next);
        }}
      />
    );
  }
  await act(() =>
    root.render(
      <dialog open>
        <Picker />
      </dialog>,
    ),
  );
  await press(segment("hour"), "ArrowUp");
  expect(changed).not.toHaveBeenCalled();
  const trigger = container.querySelector<HTMLButtonElement>("[data-date-trigger]")!;
  await act(() => {
    trigger.focus();
    trigger.click();
  });
  const popup = container.querySelector<HTMLElement>('[role="dialog"]')!;
  const options = [...popup.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  expect(options).toHaveLength(2);
  expect(popup.textContent).toContain("较早（第一次）");
  expect(popup.textContent).toContain("较晚（第二次）");
  expect(container.textContent).not.toMatch(/UTC|GMT|America/);
  const laterLabel = options[1]!.closest("label")!;
  expect(laterLabel).not.toBeNull();
  expect(laterLabel.querySelector('input[type="radio"]')).toBe(options[1]);
  expect(laterLabel.textContent).toContain("较晚（第二次）");
  expect(options[1]!.checked).toBe(false);
  await act(() => laterLabel.click());
  expect(options[1]!.checked).toBe(true);
  expect(changed).toHaveBeenLastCalledWith({
    kind: "local-date-time",
    zone: newYork,
    value: { local: "2026-11-01T01:30:00", disambiguation: "later" },
  });
});

test("日历合成加载失败后程序重试保留属性，随后可正常键盘选日和切换中英文按钮", async () => {
  let rejectLoad!: (error: Error) => void;
  const load = vi
    .fn<() => Promise<typeof MonthCalendar>>()
    .mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectLoad = reject;
        }),
    )
    .mockResolvedValueOnce(MonthCalendar);
  const { component: DailyCalendar } = deferredUi("日记日历", load);
  const change = vi.fn();
  const props = {
    value: "2026-08-30",
    today: "2026-08-31",
    availableDates: new Set(["2026-08-30"]),
    onChange: change,
  };
  expect(load).not.toHaveBeenCalled();
  await act(() => root.render(<DailyCalendar language="zh-CN" {...props} />));
  expect(container.querySelector('[role="status"]')?.textContent).toBe("正在加载日记日历…");
  expect(container.querySelector(".hu-month-calendar")).toBeNull();
  await act(() => rejectLoad(new Error("synthetic lazy-load failure")));
  expect(container.textContent).toContain("日记日历加载失败");
  expect(container.textContent).not.toContain("synthetic lazy-load failure");
  const retry = [...container.querySelectorAll("button")].find((button) => button.textContent === "重试")!;
  await act(() => retry.click());
  expect(load).toHaveBeenCalledTimes(2);
  const grid = container.querySelector<HTMLElement>('.hu-calendar-scroll > [role="grid"]')!;
  const active = () => grid.querySelector<HTMLButtonElement>('button[tabindex="0"]')!;
  expect(active().dataset.date).toBe(props.value);
  expect(active().dataset.hasNote).toBe("true");
  expect(container.querySelector('button[aria-label="上个月"]')).not.toBeNull();
  expect(container.querySelector('button[aria-label="下个月"]')).not.toBeNull();
  await act(() => active().focus());
  await press(active(), "ArrowRight");
  expect(active().dataset.date).toBe(props.today);
  expect(document.activeElement).toBe(active());
  await act(() => root.render(<DailyCalendar language="en-US" {...props} />));
  expect(container.querySelector('button[aria-label="Previous month"]')).not.toBeNull();
  expect(container.querySelector('button[aria-label="Next month"]')).not.toBeNull();
  expect(active().dataset.date).toBe(props.today);
  expect(document.activeElement).toBe(active());
  expect(change).not.toHaveBeenCalled();
  await act(() => active().click());
  expect(change).toHaveBeenLastCalledWith(props.today);
});
