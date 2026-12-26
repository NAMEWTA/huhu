// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CommentsHost } from "../src/ui/comments/CommentsHost.js";
import type { CommentsPanelSurfaceProps } from "../src/ui/comments/CommentsPanelSurface.js";
import { n } from "../src/ui/i18n.js";

// Simulate the synchronous stylesheet insertion made by Vite before its import
// settles. On retry Vite remembers the URL and will not insert the link again.
const styles = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock("../src/ui/notes-feature-intent.js", async (original) => {
  const actual = await original<typeof import("../src/ui/notes-feature-intent.js")>();
  return {
    ...actual,
    notesFeature: <M extends object>(load: () => Promise<M>) =>
      actual.notesFeature(() => {
        styles.insert();
        return load();
      }),
  };
});

const link = () => document.head.querySelector<HTMLLinkElement>('link[href$="/synthetic-panel.css"]')!;
afterEach(() => {
  cleanup();
  link()?.remove();
  vi.doUnmock("../src/ui/comments/CommentsPanelSurface.js");
});

test("附件首次打开批注失败可原地重试，样式就绪才展示当前附件，保留正文", async () => {
  const first = Promise.withResolvers<void>();
  const entered = vi.fn();
  vi.doMock("../src/ui/comments/CommentsPanelSurface.js", async () => {
    entered();
    await first.promise;
    throw new Error("synthetic import failure");
  });
  const flush = vi.fn(async () => true);
  const view = (path?: string, readOnly = false) => (
    <>
      <textarea aria-label="正文" />
      {path && <CommentsHost path={path} paths={[path]} readOnly={readOnly} flush={flush} />}
    </>
  );
  const page = render(view());
  const body = screen.getByLabelText<HTMLTextAreaElement>("正文");
  fireEvent.change(body, { target: { value: "未保存的末字" } });
  expect(entered).not.toHaveBeenCalled();
  page.rerender(view("first.pdf"));
  await vi.waitFor(() => expect(entered).toHaveBeenCalledOnce());
  await act(async () => {
    first.resolve();
    await vi.dynamicImportSettled();
  });
  expect(screen.getByRole("alert").textContent).toContain("无法加载批注面板");
  expect(screen.getByLabelText("正文")).toBe(body);
  const retry = () => fireEvent.click(screen.getByRole("button", { name: "重试加载批注面板" }));
  const second = Promise.withResolvers<void>();
  vi.doMock("../src/ui/comments/CommentsPanelSurface.js", async () => {
    await second.promise;
    throw new Error("synthetic preload failure");
  });
  styles.insert.mockImplementationOnce(() => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/assets/synthetic-panel.css";
    document.head.append(css);
  });
  retry();
  const failed = link();
  await act(async () => {
    failed.dispatchEvent(new Event("error"));
    second.resolve();
    await vi.dynamicImportSettled();
  });
  expect(screen.getByRole("alert").textContent).toContain("无法加载批注面板");
  const shown = vi.fn();
  vi.doMock("../src/ui/comments/CommentsPanelSurface.js", () => ({
    default: (props: CommentsPanelSurfaceProps) => {
      shown(props);
      return <p>{props.path}</p>;
    },
  }));
  retry();
  const replacement = link();
  expect(replacement).not.toBe(failed);
  page.rerender(view("second.pdf", true));
  expect(screen.getByText(n.loadingComments)).toBeTruthy();
  expect(styles.insert).toHaveBeenCalledTimes(2);
  expect(shown).not.toHaveBeenCalled();
  await act(async () => {
    Object.defineProperty(replacement, "sheet", { value: { disabled: false } });
    replacement.dispatchEvent(new Event("load"));
    await vi.dynamicImportSettled();
  });
  expect(await screen.findByText("second.pdf")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(shown).toHaveBeenCalledWith({
    path: "second.pdf",
    paths: ["second.pdf"],
    readOnly: true,
    readOnlyReason: n.commentsReadOnly,
    flush,
  });
  expect(screen.getByLabelText("正文")).toBe(body);
  expect(body.value).toBe("未保存的末字");
  expect(flush).not.toHaveBeenCalled();
  page.rerender(view());
  page.rerender(view("third.pdf"));
  expect(screen.getByText("third.pdf")).toBeTruthy();
  expect(styles.insert).toHaveBeenCalledTimes(3);
});
