// @vitest-environment jsdom
import { act, Profiler, useState } from "react";
import { expect, test, vi } from "vitest";
import { TimeArc } from "../src/components/TimeArc.js";
import { renderUi } from "./render-ui.js";

function pointer(element: Element, type: string, clientX: number, pointerId = 7) {
  return act(() => {
    const event = new MouseEvent(type, { clientX, button: 0, bubbles: true, cancelable: true });
    Object.defineProperties(event, { pointerId: { value: pointerId }, isPrimary: { value: true } });
    element.dispatchEvent(event);
  });
}

function pointerFixture(range: HTMLInputElement, width = 240) {
  const rect = { x: 20, y: 0, left: 20, top: 0, right: 20 + width, bottom: 90, width, height: 90, toJSON: () => ({}) };
  vi.spyOn(range, "getBoundingClientRect").mockReturnValue(rect);
  let captured: number | null = null;
  Object.assign(range, {
    setPointerCapture: (id: number) => (captured = id),
    hasPointerCapture: (id: number) => captured === id,
    releasePointerCapture: (id: number) => {
      if (captured === id) captured = null;
    },
  });
}

const x = (minute: number) => 20 + (240 * minute) / 1440;
const keys = (range: HTMLElement, key: string) =>
  act(() => {
    range.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

test("同一次真实全天滑尺手势越过四时段；松手才向原表单送入一次分钟", async () => {
  const changed = vi.fn();
  function Clock() {
    const [value, setValue] = useState<string | null>("07:15");
    return (
      <TimeArc
        label="提醒时间"
        value={value}
        onChange={(next) => {
          changed(next);
          setValue(next);
        }}
      />
    );
  }
  const { host } = await renderUi(<Clock />);
  const control = host.querySelector<HTMLElement>(".hu-time-arc")!;
  const range = host.querySelector<HTMLInputElement>('input[type="range"]')!;
  const dial = host.querySelector<HTMLElement>(".hu-arc-dial")!;
  pointerFixture(range);
  expect([range.min, range.max, range.step]).toEqual(["0", "1439", "1"]);
  expect([...dial.querySelectorAll("svg.hu-arc-horizon text")].map((el) => el.textContent)).toEqual([
    "00",
    "06",
    "12",
    "18",
    "24",
  ]);

  await pointer(range, "pointerdown", x(435));
  for (const [minute, period, time, phase] of [
    [435, "上午", "07:15", "morning"],
    [810, "下午", "13:30", "day"],
    [1080, "傍晚", "18:00", "evening"],
    [1140, "夜间", "19:00", "night"],
  ] as const) {
    await pointer(range, "pointermove", x(minute));
    expect(control.querySelector(".hu-arc-heading strong")?.textContent).toBe(period);
    expect(control.dataset.phase).toBe(phase);
    expect(range.getAttribute("aria-valuetext")).toBe(time);
    expect(changed).not.toHaveBeenCalled();
  }
  await pointer(range, "pointerup", x(1140));
  expect(changed).toHaveBeenCalledExactlyOnceWith("19:00");
  expect(dial.querySelector(".hu-arc-sun .hu-arc-moon")).not.toBeNull();

  // Unsnapped minute, exact endpoints and keyboard semantics stay independent.
  await act(() => control.querySelector<HTMLButtonElement>('[role="switch"]')!.click());
  await pointer(range, "pointerdown", x(1081));
  await pointer(range, "pointerup", x(1081));
  expect(changed).toHaveBeenLastCalledWith("18:01");
  await pointer(range, "pointerdown", x(1081));
  await pointer(range, "pointermove", 500);
  expect(range.getAttribute("aria-valuetext")).toBe("23:59");
  await pointer(range, "pointerup", 500);
  expect(changed).toHaveBeenLastCalledWith("23:59");
  await keys(range, "ArrowRight");
  expect(range.getAttribute("aria-valuetext")).toBe("23:59");
  await keys(range, "Home");
  expect(changed).toHaveBeenLastCalledWith("00:00");
  await keys(range, "ArrowLeft");
  expect(range.getAttribute("aria-valuetext")).toBe("00:00");
  await keys(range, "PageUp");
  expect(changed).toHaveBeenLastCalledWith("01:00");
});

test("取消手势、丢失捕获、外部值更新和禁用不提交中间分钟或把空值变成默认值", async () => {
  const changed = vi.fn();
  const view = (value: string | null, disabled = false, interactionSource = "first") => {
    const props = { label: "提醒", value, disabled, interactionSource, onChange: changed };
    return <TimeArc {...props} />;
  };
  const { host, render } = await renderUi(view(null));
  const range = host.querySelector<HTMLInputElement>('input[type="range"]')!;
  pointerFixture(range);
  await pointer(range, "pointerdown", x(810));
  expect(range.getAttribute("aria-valuetext")).toBe("13:30");
  await pointer(range, "pointercancel", x(810));
  expect(range.getAttribute("aria-valuetext")).toBe("未设置");
  expect(changed).not.toHaveBeenCalled();

  await render(view("07:15"));
  await pointer(range, "pointerdown", x(435));
  await pointer(range, "pointermove", x(1140));
  await pointer(range, "lostpointercapture", x(1140));
  await pointer(range, "pointerup", x(1140));
  expect(range.getAttribute("aria-valuetext")).toBe("07:15");
  expect(changed).not.toHaveBeenCalled();

  await pointer(range, "pointerdown", x(810));
  await render(view("18:00"));
  await pointer(range, "pointerup", x(810));
  expect(range.getAttribute("aria-valuetext")).toBe("18:00");
  expect(changed).not.toHaveBeenCalled();

  // Equal HH:mm in a different date/zone is still a different parent's source.
  await pointer(range, "pointerdown", x(810));
  await render(view("18:00", false, "second"));
  await pointer(range, "pointerup", x(810));
  expect(range.getAttribute("aria-valuetext")).toBe("18:00");
  expect(changed).not.toHaveBeenCalled();

  await pointer(range, "pointerdown", x(435));
  await render(view("18:00", true, "second"));
  await pointer(range, "pointerup", x(435));
  await pointer(range, "pointerdown", x(810));
  await pointer(range, "pointerup", x(810));
  await keys(range, "End");
  expect(range.disabled).toBe(true);
  expect(range.getAttribute("aria-valuetext")).toBe("18:00");
  expect(changed).not.toHaveBeenCalled();
});

test("强制颜色使用原 range 输入，过程仅预览且原生取消不会提交", async () => {
  vi.stubGlobal("matchMedia", (query: string) =>
    Object.assign(new EventTarget(), { matches: query === "(forced-colors: active)" }),
  );
  const changed = vi.fn();
  function Clock() {
    const [value, setValue] = useState<string | null>("07:15");
    return (
      <TimeArc
        label="提醒"
        value={value}
        onChange={(next) => {
          changed(next);
          setValue(next);
        }}
      />
    );
  }
  const { host } = await renderUi(<Clock />);
  const range = host.querySelector<HTMLInputElement>('input[type="range"]')!;
  pointerFixture(range);
  const slide = (minute: number) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(range, String(minute));
      range.dispatchEvent(new Event("input", { bubbles: true }));
    });
  await pointer(range, "pointerdown", x(435));
  await slide(1080);
  expect(range.getAttribute("aria-valuetext")).toBe("18:00");
  expect(changed).not.toHaveBeenCalled();
  await pointer(range, "pointercancel", x(1080));
  expect(range.getAttribute("aria-valuetext")).toBe("07:15");
  expect(changed).not.toHaveBeenCalled();
  await pointer(range, "pointerdown", x(435));
  await slide(1140);
  await pointer(range, "pointerup", x(1140));
  expect(changed).toHaveBeenCalledExactlyOnceWith("19:00");
});

test("同屏两份全天时刻拥有各自的值、吸附、捕获和 SVG 资源", async () => {
  const writes = [vi.fn(), vi.fn()];
  function Pair() {
    const [a, setA] = useState("07:15");
    const [b, setB] = useState("19:00");
    return (
      <>
        <TimeArc
          label="甲提醒"
          value={a}
          onChange={(next) => {
            writes[0]!(next);
            setA(next);
          }}
        />
        <TimeArc
          label="乙提醒"
          value={b}
          onChange={(next) => {
            writes[1]!(next);
            setB(next);
          }}
        />
      </>
    );
  }
  const { host } = await renderUi(<Pair />);
  const [first, second] = [...host.querySelectorAll<HTMLElement>(".hu-time-arc")];
  const control = (el: HTMLElement) => el.querySelector<HTMLInputElement>('input[type="range"]')!;
  const [one, two] = [control(first!), control(second!)];
  pointerFixture(one);
  pointerFixture(two);
  expect(one.getAttribute("aria-label")).toBe("甲提醒滑尺");
  expect(two.getAttribute("aria-label")).toBe("乙提醒滑尺");
  const svgIds = [...host.querySelectorAll("svg.hu-arc-horizon [id]")].map((el) => el.id);
  expect(svgIds).toHaveLength(4);
  expect(new Set(svgIds).size).toBe(4);
  for (const card of [first!, second!]) {
    const own = new Set([...card.querySelectorAll("[id]")].map((el) => el.id));
    for (const painted of card.querySelectorAll("[fill^='url('], [stroke^='url(']")) {
      const reference =
        (painted.getAttribute("fill") ?? "").match(/^url\(#(.+)\)$/) ??
        (painted.getAttribute("stroke") ?? "").match(/^url\(#(.+)\)$/);
      expect(reference && own.has(reference[1]!)).toBe(true);
    }
  }
  await act(() => first!.querySelector<HTMLButtonElement>('[role="switch"]')!.click());
  expect(first!.dataset.snap).toBe("false");
  expect(second!.dataset.snap).toBe("true");
  await pointer(one, "pointerdown", x(435), 7);
  await pointer(one, "pointermove", x(1081), 7);
  expect(one.getAttribute("aria-valuetext")).toBe("18:01");
  expect(two.getAttribute("aria-valuetext")).toBe("19:00");
  expect(writes[0]).not.toHaveBeenCalled();
  expect(writes[1]).not.toHaveBeenCalled();
  await pointer(one, "pointercancel", x(1081), 7);
  expect(one.getAttribute("aria-valuetext")).toBe("07:15");
  await pointer(two, "pointerdown", x(1140), 8);
  await pointer(two, "pointermove", x(810), 8);
  await pointer(two, "pointerup", x(810), 8);
  expect(writes[0]).not.toHaveBeenCalled();
  expect(writes[1]).toHaveBeenCalledExactlyOnceWith("13:30");
  expect(one.getAttribute("aria-valuetext")).toBe("07:15");
  expect(two.getAttribute("aria-valuetext")).toBe("13:30");
  await keys(one, "End");
  expect(writes[0]).toHaveBeenCalledExactlyOnceWith("23:59");
  expect(two.getAttribute("aria-valuetext")).toBe("13:30");
});

test("滑尺重复报告同一位置时不重新提交预览，相同吸附分钟内仍追随指针", async () => {
  const changed = vi.fn();
  const commits = vi.fn();
  const { host } = await renderUi(
    <Profiler id="arc" onRender={commits}>
      <TimeArc label="提醒时间" value="07:15" onChange={changed} />
    </Profiler>,
  );
  const slider = host.querySelector<HTMLInputElement>('input[type="range"]')!;
  pointerFixture(slider, 1440);
  const point = host.querySelector<SVGGElement>(".hu-arc-sun")!;
  await pointer(slider, "pointerdown", 20 + 810);
  const prior = point.style.transform;
  commits.mockClear();
  await pointer(slider, "pointermove", 20 + 810);
  expect(commits).not.toHaveBeenCalled();
  await pointer(slider, "pointermove", 20 + 811);
  expect(point.style.transform).not.toBe(prior);
  expect(slider.getAttribute("aria-valuetext")).toBe("13:30");
  expect(changed).not.toHaveBeenCalled();
  await pointer(slider, "pointerup", 20 + 811);
  expect(changed).toHaveBeenCalledExactlyOnceWith("13:30");
});
