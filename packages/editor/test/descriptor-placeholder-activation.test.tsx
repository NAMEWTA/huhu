// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Pencil } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { DescriptorPlaceholder } from "../src/vendor/open-knowledge/app/src/editor/components/DescriptorPlaceholder";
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
