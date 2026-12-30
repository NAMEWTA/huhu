// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Pencil } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { DescriptorPlaceholder } from "../src/vendor/open-knowledge/app/src/editor/components/DescriptorPlaceholder";
import { createAtomicView } from "../src/vendor/open-knowledge/app/src/editor/components/DeferredAtomicView";

vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
afterEach(cleanup);

test("descriptor pointer and keyboard activation hand the same real opener to a delayed source editor", () => {
  const open = vi.fn<(element: HTMLDivElement) => void>();
  const parentDown = vi.fn();
  render(
    <div onMouseDown={parentDown}>
      <button>current editor focus</button>
      <DescriptorPlaceholder Icon={Pencil} label="Edit formula" onClick={open} />
    </div>,
  );
  const previous = screen.getByRole("button", { name: "current editor focus" });
  const opener = screen.getByRole("button", { name: "Edit formula" });
  const label = screen.getByText("Edit formula");
  previous.focus();
  expect(fireEvent.mouseDown(label)).toBe(false);
  expect(parentDown).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(previous);
  fireEvent.click(label);
  expect(open.mock.calls[0]?.[0]).toBe(opener);
  for (const key of ["Enter", " "]) expect(fireEvent.keyDown(opener, { key })).toBe(false);
  expect(open.mock.calls.map(([element]) => element)).toEqual([opener, opener, opener]);
  expect(fireEvent.keyDown(opener, { key: "ArrowDown" })).toBe(true);
  expect(open).toHaveBeenCalledTimes(3);
  expect(opener.getAttribute("contenteditable")).toBe("false");
  expect(opener.tabIndex).toBe(-1);
});

test("the unchanged properties action may still ignore its activation element", () => {
  let count = 0;
  render(<DescriptorPlaceholder Icon={Pencil} label="Properties" onClick={() => count++} />);
  fireEvent.click(screen.getByText("Properties"));
  fireEvent.keyDown(screen.getByRole("button", { name: "Properties" }), { key: "Enter" });
  expect(count).toBe(2);
});

test("an unavailable atom stays outside editable content and only explicit retry mounts current views", async () => {
  const retry = Promise.withResolvers<void>();
  const rendered = vi.fn();
  let attempts = 0;
  const load = vi.fn(async () => {
    if (++attempts === 1) throw new Error("offline");
    await retry.promise;
    return {
      Body: ({ src }: { src: string }) => {
        rendered(src);
        return <span>{src}</span>;
      },
      Lightbox: () => <span>expanded</span>,
    };
  });
  const bind = createAtomicView(load);
  const Body = bind((module) => module.Body);
  const Lightbox = bind((module) => module.Lightbox, { secondary: true });
  const selected = vi.fn();
  const preview = (src: string) => (
    <div onClick={selected}>
      <Body src={src} />
      <Lightbox />
    </div>
  );
  expect(load).not.toHaveBeenCalled();
  const app = render(preview("closed"));
  await screen.findByRole("button", { name: "Retry" });
  app.rerender(null);
  app.rerender(preview("old"));
  const button = screen.getByRole("button", { name: "Retry" });
  expect(button.closest('[contenteditable="false"][data-clipboard-omit="true"]')).not.toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
  fireEvent.click(button);
  expect(selected).not.toHaveBeenCalled();
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  app.rerender(null);
  app.rerender(preview("current"));
  await act(async () => retry.resolve());
  expect(screen.getByText("current")).toBeTruthy();
  expect(screen.getByText("expanded")).toBeTruthy();
  expect(rendered.mock.calls.flat()).toEqual(["current"]);
  expect(load).toHaveBeenCalledTimes(2);
});
