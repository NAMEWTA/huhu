// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { createCompactReferenceCatalog } from "@huhu/editor/compact-reference";
import { TaskReferenceRows } from "../src/ui/TaskReferenceRows.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const pages = [
  { path: "项目/深层/会议 纪要.mdx" },
  { path: "项目/深层/首页.md" },
  { path: "甲/同名.md" },
  { path: "乙/同名.md" },
  { path: "报告/" },
  { path: "报告/index.md" },
  { path: "首页.mdx" },
  { path: "附件/示意图.png" },
];
const catalog = createCompactReferenceCatalog(pages);

test("精确中文空格、MDX、无扩展名、根锚定、唯一短名、目录首页与重名", () => {
  expect(catalog.resolve("项目/深层/会议 纪要.mdx")).toEqual({ state: "resolved", path: "项目/深层/会议 纪要.mdx" });
  expect(catalog.resolve("/项目/深层/会议 纪要")).toEqual({ state: "resolved", path: "项目/深层/会议 纪要.mdx" });
  expect(catalog.resolve("会议 纪要")).toEqual({ state: "resolved", path: "项目/深层/会议 纪要.mdx" });
  expect(catalog.resolve("首页")).toEqual({ state: "resolved", path: "首页.mdx" });
  expect(catalog.resolve("报告")).toEqual({ state: "resolved", path: "报告/index.md" });
  expect(catalog.resolve("报告/")).toEqual({ state: "resolved", path: "报告/index.md" });
  expect(catalog.resolve("同名")).toEqual({ state: "ambiguous", candidates: ["乙/同名.md", "甲/同名.md"] });
  expect(catalog.resolve("/同名")).toEqual({ state: "unresolved" });
  expect(catalog.resolve("项目/深层/会议 纪要.md")).toEqual({ state: "unresolved" });
  expect(catalog.resolve("示意图.png")).toEqual({ state: "asset", path: "附件/示意图.png" });
});

test("B11 目录链接精确匹配获准首页，歧义不代选，空目录仍可打开", () => {
  const folder = "项目/Docs/";
  const index = folder + "index.mdx";
  const allowed = [
    { path: folder },
    { path: "项目/docs/index.md" },
    { path: "项目/Docs.md" },
    { path: "其他/index.md" },
  ];
  const empty = createCompactReferenceCatalog(allowed);
  expect(empty.resolve(folder)).toEqual({ state: "folder", path: folder });
  expect(empty.resolve("项目/DOCS/")).toEqual({ state: "unresolved" });
  expect(empty.resolve("项目/docs/")).toEqual({ state: "unresolved" });
  const one = createCompactReferenceCatalog([...allowed, { path: index }]);
  expect(one.resolve("/" + folder)).toEqual({ state: "resolved", path: index });
  expect(one.resolve("项目/Docs")).toEqual({ state: "resolved", path: "项目/Docs.md" });
  const both = createCompactReferenceCatalog([...allowed, { path: index }, { path: folder + "index.md" }]);
  expect(both.resolve(folder)).toEqual({ state: "ambiguous", candidates: [folder + "index.md", index] });
  expect(both.resolve(index)).toEqual({ state: "resolved", path: index });
});

test("真实相关资源行不信旧 exists 布尔：已授权真目标可打开，加载失败不伪造缺失/创建", () => {
  const refs = [
    { path: "项目/深层/会议 纪要", exists: false, from: "task", kind: "file" as const },
    { path: "同名", exists: true, from: "task", kind: "file" as const },
    { path: "未找到", exists: false, from: "task", kind: "file" as const },
    { path: "尚未建立.mdx", exists: false, from: "task", kind: "file" as const },
    { path: "报告/", exists: true, from: "task", kind: "folder" as const },
  ];
  const opened = vi.fn();
  let current = catalog;
  const resolve = (path: string) => current.resolve(path);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const element = document.createElement("div");
  const root = createRoot(element);
  const button = (name: string) =>
    Array.from(element.querySelectorAll("button")).find((b) => b.textContent?.trim() === name);
  const render = (status: "loading" | "ready" | "unavailable") =>
    act(() =>
      root.render(
        <TaskReferenceRows references={refs} status={status} catalog={catalog} resolve={resolve} onOpen={opened} />,
      ),
    );
  try {
    render("loading");
    expect(element.textContent).toContain("正在核对资源…");
    expect(element.textContent).not.toContain("当前获准列表中未找到");
    render("ready");
    for (const name of ["项目/深层/会议 纪要", "甲/同名.md", "乙/同名.md"]) {
      expect(button(name)?.dataset.contentVariant).toBe("link");
      expect(button(name)?.dataset.contentLinkLayout).toBe("full-row");
    }
    act(() => button("项目/深层/会议 纪要")!.click());
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened.mock.calls[0]?.[0]).toBe("项目/深层/会议 纪要.mdx");
    expect(opened.mock.calls[0]?.[1]()).toBe(true);
    expect(element.textContent).toContain("多个符合的资源，请选择");
    act(() => button("甲/同名.md")!.click());
    expect(opened.mock.calls[1]?.[0]).toBe("甲/同名.md");
    act(() => button("报告/")!.click());
    expect(opened.mock.calls[2]?.[0]).toBe("报告/index.md");
    expect(opened.mock.calls[2]?.[1]()).toBe(true);
    current = createCompactReferenceCatalog([{ path: "乙/同名.md" }, { path: "报告/" }]);
    expect(opened.mock.calls[1]?.[1]()).toBe(false);
    expect(opened.mock.calls[2]?.[1]()).toBe(false);
    act(() => button("报告/")!.click());
    expect(opened).toHaveBeenCalledTimes(3);
    expect(element.textContent).toContain("当前获准列表中未找到");
    expect(element.textContent).toContain("未能证明目标真实缺失与写权限；请在知识库确认父目录后新建。");
    expect(element.textContent).toContain("当前新建能力仅支持 .md，不会把 .mdx 改成 .md。");
    expect([...element.querySelectorAll("button")].some((b) => b.textContent?.includes("创建"))).toBe(false);
    render("unavailable");
    expect(element.textContent).toContain("无法核对资源，请重试");
    expect(button("项目/深层/会议 纪要")).toBeUndefined();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
