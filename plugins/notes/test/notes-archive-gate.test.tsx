// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { NotesArchiveGate } from "../src/ui/NotesArchiveGate.js";

const load = vi.hoisted(() => vi.fn<() => Promise<object>>());
vi.mock("../src/ui/knowledge-view-assets.js", async () => {
  const { notesFeature } = await import("../src/ui/notes-feature-intent.js");
  return { archiveViewAssets: notesFeature(load) };
});
afterEach(cleanup);

test("a restored archive waits for assets, cancels stale results and retries without replacing a warm list", async () => {
  const abandoned = Promise.withResolvers<object>();
  const retry = Promise.withResolvers<object>();
  load
    .mockReturnValueOnce(abandoned.promise)
    .mockRejectedValueOnce(new Error("archive assets unavailable"))
    .mockReturnValueOnce(retry.promise);
  const show = vi.fn((scope: string | null) => <input aria-label="档案目录" data-current={scope} />);
  const pane = (scope: string | null) => <NotesArchiveGate scope={scope}>{() => show(scope)}</NotesArchiveGate>;
  const view = render(pane(null));
  const mounted: Node[] = [];
  const observer = new MutationObserver((records) => {
    for (const { addedNodes } of records) {
      for (const node of addedNodes) if (node instanceof HTMLInputElement) mounted.push(node);
    }
  });
  observer.observe(view.container, { childList: true, subtree: true });
  expect(load).not.toHaveBeenCalled();
  view.rerender(pane("vault-a:record"));
  expect(screen.getByRole("status")).toBeTruthy();
  expect(show).not.toHaveBeenCalled();
  view.rerender(pane(null));
  await act(async () => abandoned.reject(new Error("已离开")));
  expect(screen.queryByRole("alert")).toBeNull();

  view.rerender(pane("vault-b:type"));
  expect((await screen.findByRole("alert")).textContent).toContain("archive assets unavailable");
  fireEvent.click(screen.getByRole("button", { name: "重试" }));
  expect(screen.queryByRole("alert")).toBeNull();
  view.rerender(pane("vault-b:record"));
  expect(load).toHaveBeenCalledTimes(3);
  expect(show).not.toHaveBeenCalled();
  await act(async () => retry.resolve({}));
  // A render may be replayed. Check every proposed scope and count actual DOM insertions.
  expect(new Set(show.mock.calls.map(([scope]) => scope))).toEqual(new Set(["vault-b:record"]));
  const list = screen.getByRole("textbox", { name: "档案目录" });
  list.focus();
  view.rerender(pane("vault-b:type"));
  expect(screen.getByRole("textbox")).toBe(list);
  expect(document.activeElement).toBe(list);
  await Promise.resolve();
  observer.disconnect();
  expect(mounted).toHaveLength(1);
  expect(mounted[0]).toBe(list);
  expect(list.getAttribute("data-current")).toBe("vault-b:type");
  expect(load).toHaveBeenCalledTimes(3);
});
