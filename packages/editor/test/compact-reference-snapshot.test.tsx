// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CompactMarkdownInput, CompactMarkdownView, type CompactPage } from "../src/rich/compact";
import { usePageList } from "../src/vendor/open-knowledge/app/src/components/PageListContext";
import { resolveWikiLinkTargetDocName } from "../src/vendor/open-knowledge/core/src/utils/wiki-link-resolve";
import "./vendor-jsdom-setup";

const { catalogs } = vi.hoisted(() => ({ catalogs: new Map<string, ReturnType<typeof usePageList>>() }));
vi.mock("@/lib/i18n", async () => {
  const { i18n } = await import("@lingui/core");
  i18n.load("en", {});
  i18n.activate("en");
  return { i18n };
});
vi.mock("@/lib/activate-locale", () => ({ dynamicActivate: async () => undefined, getRequestedLocale: () => "en" }));
vi.mock("@lingui/core/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("../src/rich/RichMarkdownEditor", async () => {
  const { usePageList } = await import("../src/vendor/open-knowledge/app/src/components/PageListContext");
  return {
    RichMarkdownEditor({ docName }: { docName: string }) {
      const catalog = usePageList();
      catalogs.set(docName, catalog);
      return <button onClick={() => catalog.addPage("Local/New note")}>{docName}</button>;
    },
  };
});

afterEach(() => {
  cleanup();
  catalogs.clear();
});

test("紧凑读写共用原资料库清单，切换快照后同步重建并保留标题、大小写和重名语义", async () => {
  const first: readonly CompactPage[] = [{ path: "Work/Report.md", title: "工作报告" }, { path: "Home/Report.MDX" }, { path: "Work/chart.png" }];
  const second: readonly CompactPage[] = [{ path: "Home/Report.MDX" }, { path: "Other/An update.md" }];
  const show = (pages: readonly CompactPage[]) => (
    <>
      <CompactMarkdownView id="a" value="" pages={pages} />
      <CompactMarkdownInput id="b" value="" pages={pages} onChange={() => {}} />
    </>
  );
  const { rerender } = render(show(first));
  const view = () => catalogs.get("compact-view/a")!;
  const input = () => catalogs.get("compact-input/b")!;
  const resolve = (target: string, value = view()) => resolveWikiLinkTargetDocName(target, value);
  await screen.findByText("compact-input/b");
  expect(view().loading).toBe(false);
  expect(input().pages).toBe(view().pages);
  expect(input().pagesBySlug).toBe(view().pagesBySlug);
  expect(input().pagesByBasename).toBe(view().pagesByBasename);
  expect(view().pageTitles.get("Work/Report")).toBe("工作报告");
  expect(view().pageMeta.get("Home/Report")?.docExt).toBe("mdx");
  expect([...view().filePaths]).toEqual(["Work/chart.png"]);
  expect(resolve("work/report")).toBe("Work/Report");
  expect(resolve("report")).toBe("Home/Report");

  fireEvent.click(screen.getByText("compact-input/b"));
  expect(resolve("local/new note", input())).toBe("Local/New note");
  expect(view().pages.has("Local/New note")).toBe(false);
  rerender(show([...first, { path: "Local/New note.md" }]));
  await waitFor(() => expect(input().pagesBySlug).toBe(view().pagesBySlug));
  expect(resolve("Local/New note")).toBe("Local/New note");

  rerender(show(second));
  expect(input().pagesBySlug).toBe(view().pagesBySlug);
  expect(resolve("report")).toBe("Home/Report");
  expect(resolve("work/report")).toBeUndefined();
  expect(resolve("local/new note")).toBeUndefined();
  expect(resolve("an update")).toBe("Other/An update");
  expect(view().filePaths.size).toBe(0);
});
