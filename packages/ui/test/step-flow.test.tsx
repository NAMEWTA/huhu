// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MotionProvider } from "../src/index.js";
import { StepFlow, type StepFlowProps } from "../src/step-flow.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const steps = [
  { id: "a", label: "账户信息" },
  { id: "b", label: "验证连接" },
  { id: "c", label: "选择文件夹" },
];

function Harness(props: Partial<StepFlowProps> & { initial?: number }) {
  const [active, setActive] = useState(props.initial ?? 0);
  return (
    <div>
      <button type="button" data-testid="next" onClick={() => setActive((value) => value + 1)} />
      <button type="button" data-testid="prev" onClick={() => setActive((value) => value - 1)} />
      <StepFlow
        steps={props.steps ?? steps}
        activeStep={active}
        {...(props.focusTarget && { focusTarget: props.focusTarget })}
        {...(props.compact && { compact: props.compact })}
        renderStep={(step) => (
          <div>
            <p>{step.id}</p>
            {step.id === "a" && <input aria-label="first" defaultValue="" />}
            {step.id === "b" && (
              <>
                <button type="button">retry</button>
                <input aria-label="marked" data-step-focus />
              </>
            )}
            {step.id === "c" && <span>no controls</span>}
          </div>
        )}
      />
    </div>
  );
}

const panel = (id: string) => host.querySelector<HTMLElement>('[data-step="' + id + '"]')!;
const click = (id: string) => act(async () => host.querySelector<HTMLElement>('[data-testid="' + id + '"]')!.click());

test("the step bar names the active step as i/N label with aria-current", async () => {
  await act(async () => root.render(<Harness />));
  const items = [...host.querySelectorAll("li")];
  expect(items.map((item) => item.textContent)).toEqual(["1/3 账户信息", "2/3 验证连接", "3/3 选择文件夹"]);
  expect(items.map((item) => item.getAttribute("aria-current"))).toEqual(["step", null, null]);
  await click("next");
  expect(host.querySelectorAll('li[aria-current="step"]')).toHaveLength(1);
  expect(host.querySelector('li[aria-current="step"]')!.textContent).toBe("2/3 验证连接");
  expect(host.querySelector(".hu-step-flow-live")!.textContent).toContain("第 2 步，共 3 步");
});

test("compact progress shows the current label and keeps one segment for every step", async () => {
  await act(async () => root.render(<Harness compact />));
  const bar = host.querySelector("ol[data-compact]")!;
  expect(bar.querySelectorAll(".hu-step-flow-bar")).toHaveLength(steps.length);
  expect(bar.querySelector(".hu-step-flow-label")?.textContent).toBe("1/3 账户信息");
  await click("next");
  expect(bar.querySelector(".hu-step-flow-label")?.textContent).toBe("2/3 验证连接");
  expect(bar.querySelector('[aria-current="step"]')?.textContent).toBe("2/3 验证连接");
});

test("panels sit before, active and after the current step and only the active one is reachable", async () => {
  await act(async () => root.render(<Harness />));
  expect(["a", "b", "c"].map((id) => panel(id).dataset.position)).toEqual(["active", "after", "after"]);
  expect(["a", "b", "c"].map((id) => panel(id).hasAttribute("inert"))).toEqual([false, true, true]);
  expect(["a", "b", "c"].map((id) => panel(id).getAttribute("aria-hidden"))).toEqual([null, "true", "true"]);
  await click("next");
  await click("next");
  expect(["a", "b", "c"].map((id) => panel(id).dataset.position)).toEqual(["before", "before", "active"]);
  // The step that was left turns inert in the same commit, not after the transition.
  expect(panel("b").hasAttribute("inert")).toBe(true);
  expect(panel("b").getAttribute("aria-hidden")).toBe("true");
  await click("prev");
  expect(["a", "b", "c"].map((id) => panel(id).dataset.position)).toEqual(["before", "active", "after"]);
});

test("steps stay mounted so typed input survives a round trip", async () => {
  await act(async () => root.render(<Harness />));
  const input = host.querySelector<HTMLInputElement>('[aria-label="first"]')!;
  input.value = "kept";
  await click("next");
  await click("prev");
  expect(host.querySelector<HTMLInputElement>('[aria-label="first"]')).toBe(input);
  expect(input.value).toBe("kept");
});

test("focus does not move on mount and follows the new step afterwards", async () => {
  const outside = document.body.appendChild(document.createElement("button"));
  outside.focus();
  await act(async () => root.render(<Harness />));
  expect(document.activeElement).toBe(outside);
  outside.remove();
  await click("next");
  // data-step-focus beats the first focusable control.
  expect(document.activeElement).toBe(host.querySelector('[aria-label="marked"]'));
  await click("prev");
  expect(document.activeElement).toBe(host.querySelector('[aria-label="first"]'));
  await click("next");
  await click("next");
  // A step with no controls focuses its own container.
  expect(document.activeElement).toBe(panel("c"));
});

test("focusTarget overrides the default and falls back when it returns nothing", async () => {
  const target = vi.fn((index: number, element: HTMLElement) =>
    index === 1 ? element.querySelector<HTMLElement>("button") : undefined,
  );
  await act(async () => root.render(<Harness focusTarget={target} />));
  await click("next");
  expect(document.activeElement!.textContent).toBe("retry");
  await click("prev");
  expect(document.activeElement).toBe(host.querySelector('[aria-label="first"]'));
  expect(target).toHaveBeenCalledWith(0, panel("a"));
});

test("an out-of-range step is clamped", async () => {
  await act(async () => root.render(<Harness initial={9} />));
  expect(panel("c").dataset.position).toBe("active");
  await act(async () => root.render(<Harness key="negative" initial={-4} />));
  expect(panel("a").dataset.position).toBe("active");
});

test("reduced motion marks the flow so the stylesheet applies the end state directly", async () => {
  await act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <Harness />
      </MotionProvider>,
    ),
  );
  expect(host.querySelector(".hu-step-flow")!.hasAttribute("data-reduced")).toBe(true);
  await click("next");
  expect(panel("b").dataset.position).toBe("active");
  expect(panel("a").hasAttribute("inert")).toBe(true);
});

test("a single step renders a one-item bar", async () => {
  await act(async () => root.render(<Harness steps={[steps[0]!]} />));
  expect(host.querySelectorAll("li")).toHaveLength(1);
  expect(host.querySelector("li")!.textContent).toBe("1/1 账户信息");
});

test("a step change puts the step bar and the new step at the top of the scroller, then keeps the focused control visible", async () => {
  const calls: { element: Element; options: ScrollIntoViewOptions }[] = [];
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value(this: HTMLElement, options: ScrollIntoViewOptions) {
      calls.push({ element: this, options });
    },
  });
  try {
    await act(async () => root.render(<Harness />));
    // Mounting never scrolls.
    expect(calls).toEqual([]);
    await click("next");
    const flow = host.querySelector(".hu-step-flow")!;
    const marked = host.querySelector('[aria-label="marked"]')!;
    expect(document.activeElement).toBe(marked);
    expect(calls.map((call) => call.element)).toEqual([flow, marked]);
    expect(calls[0]!.options.block).toBe("start");
    expect(calls[1]!.options.block).toBe("nearest");
    await click("prev");
    expect(calls.slice(2).map((call) => call.element)).toEqual([flow, host.querySelector('[aria-label="first"]')]);
  } finally {
    if (original) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", original);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  }
});

test("only the active panel takes part in layout so a long earlier step cannot hold the height up", () => {
  const css = readFileSync(new FileURL("../src/styles/components/step-flow.css", import.meta.url), "utf8");
  const rule = (selector: string) =>
    css.match(new RegExp(selector.replace(/[.[\]()"=:]/g, "\\$&") + "\\s*\\{([^}]*)\\}"))?.[1] ?? "";
  const leaving = rule('.hu-step-flow-panel:not([data-position="active"])');
  expect(leaving).toContain("position: absolute");
  expect(leaving).toContain("inset-block-start: 0");
  // The viewport is the containing block and clips a taller leaving panel instead of letting it cover the dialog.
  const viewport = rule(".hu-step-flow-viewport");
  expect(viewport).toContain("position: relative");
  expect(viewport).toMatch(/overflow:\s*clip/);
});
