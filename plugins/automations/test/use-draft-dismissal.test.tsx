// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { checkExitParticipants, type ExitRequest } from "@huhu/workbench";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useDraftDismissal } from "@huhu/workbench";
import { MotionProvider } from "@huhu/ui";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

interface State {
  dirty: boolean;
  locked: boolean;
  saving: boolean;
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

let onClose: () => void;
function Host({ dirty, locked, saving }: State) {
  const { confirmation, dismiss } = useDraftDismissal({
    dirty,
    locked,
    saving,
    close: onClose,
    registerLeaveGuard: undefined,
  });
  return (
    <>
      <button onClick={dismiss}>关闭表单</button>
      {confirmation}
    </>
  );
}

const show = (state: State | null) =>
  act(async () => {
    root.render(state && <Host {...state} />);
  });
const button = (text: string) =>
  Array.from(document.querySelectorAll("button")).find((element) => element.textContent?.trim() === text);

function exit(signal = new AbortController().signal) {
  const waitForUser = vi.fn((decision: Promise<unknown>) => decision);
  const request: ExitRequest = { signal, reason: "window", waitForUser: waitForUser as ExitRequest["waitForUser"] };
  return { waitForUser, result: checkExitParticipants(request) };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  onClose = vi.fn();
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  removeFakeAnimate();
  vi.unstubAllGlobals();
});

test("a save in flight holds the quit until it succeeds and the editor closes", async () => {
  await show({ dirty: true, locked: true, saving: true });
  const { waitForUser, result } = exit();
  await Promise.resolve();
  expect(waitForUser).toHaveBeenCalledTimes(1);
  await show(null);
  await expect(result).resolves.toBe(true);
});

test("a save in flight that fails with the draft still dirty asks before discarding", async () => {
  await show({ dirty: true, locked: true, saving: true });
  const { waitForUser, result } = exit();
  await show({ dirty: true, locked: false, saving: false });
  await act(async () => {});
  expect(button("放弃更改")).toBeDefined();
  expect(waitForUser).toHaveBeenCalledTimes(2);
  await act(async () => button("继续编辑")!.click());
  await expect(result).resolves.toBe(false);
});

test("a save in flight that succeeds without closing the editor allows the quit", async () => {
  await show({ dirty: true, locked: true, saving: true });
  const { result } = exit();
  await show({ dirty: false, locked: false, saving: false });
  await expect(result).resolves.toBe(true);
});

test("a save in flight that ends unconfirmed refuses the quit", async () => {
  await show({ dirty: true, locked: true, saving: true });
  const { result } = exit();
  await show({ dirty: true, locked: true, saving: false });
  await expect(result).resolves.toBe(false);
});

test("an unconfirmed write refuses the quit without waiting", async () => {
  await show({ dirty: true, locked: true, saving: false });
  const { waitForUser, result } = exit();
  await expect(result).resolves.toBe(false);
  expect(waitForUser).not.toHaveBeenCalled();
});

test("aborting while the save is in flight refuses the quit and removes its listener", async () => {
  await show({ dirty: true, locked: true, saving: true });
  const controller = new AbortController();
  const add = vi.spyOn(controller.signal, "addEventListener");
  const remove = vi.spyOn(controller.signal, "removeEventListener");
  const { result } = exit(controller.signal);
  await Promise.resolve();
  expect(add).toHaveBeenCalledTimes(1);
  controller.abort();
  await expect(result).resolves.toBe(false);
  expect(remove).toHaveBeenCalledTimes(1);
});

test("unmounting the editor while the save is in flight releases the quit", async () => {
  await show({ dirty: true, locked: true, saving: true });
  const { result } = exit();
  await show(null);
  await expect(result).resolves.toBe(true);
});

test("dirty confirmation keeps focus and waits for exit before discarding", async () => {
  const animations = installFakeAnimate();
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <Host dirty locked={false} saving={false} />
      </MotionProvider>,
    ),
  );
  const trigger = button("关闭表单")!;
  trigger.focus();
  await act(async () => trigger.click());
  const confirmation = document.querySelector<HTMLDialogElement>("dialog[open]")!;
  expect(document.activeElement).toBe(button("继续编辑"));
  await act(async () => button("继续编辑")!.click());
  expect(confirmation.hasAttribute("inert")).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => animations.slice(-2).forEach((animation) => animation.finish()));
  expect(document.activeElement).toBe(trigger);

  let departure: ReturnType<typeof exit>;
  await act(async () => {
    departure = exit();
  });
  await act(async () => button("放弃更改")!.click());
  expect(onClose).not.toHaveBeenCalled();
  expect(document.querySelector("dialog[data-closing][open]")).not.toBeNull();
  await act(async () => animations.slice(-2).forEach((animation) => animation.finish()));
  await expect(departure!.result).resolves.toBe(true);
  expect(onClose).toHaveBeenCalledTimes(1);
});
