import { expect, test } from "vitest";
import { crumbs, foldCrumbs, parentDirectory } from "../src/ui/file-address.js";

test("路径拆成根与逐级目录，尚未载入的路径没有路径段", () => {
  expect(crumbs("/")).toEqual([{ path: "/", name: "/" }]);
  expect(crumbs("/home/wta/projects")).toEqual([
    { path: "/", name: "/" },
    { path: "/home", name: "home" },
    { path: "/home/wta", name: "wta" },
    { path: "/home/wta/projects", name: "projects" },
  ]);
  expect(crumbs("")).toEqual([]);
});

test("长路径只折叠中间段，短路径完整显示，折叠段仍能定位到目标目录", () => {
  const short = crumbs("/home/wta/projects");
  expect(foldCrumbs(short)).toEqual({ head: short, folded: [], tail: [] });
  const long = crumbs("/home/wta/projects/huhu/plugins/ssh/src");
  const { head, folded, tail } = foldCrumbs(long);
  expect(head.map(({ name }) => name)).toEqual(["/", "home"]);
  expect(tail.map(({ name }) => name)).toEqual(["ssh", "src"]);
  expect(folded.map(({ path }) => path)).toEqual([
    "/home/wta",
    "/home/wta/projects",
    "/home/wta/projects/huhu",
    "/home/wta/projects/huhu/plugins",
  ]);
  expect([...head, ...folded, ...tail]).toEqual(long);
});

test("根目录和未载入时没有上级目录", () => {
  expect(parentDirectory("/")).toBeUndefined();
  expect(parentDirectory("")).toBeUndefined();
  expect(parentDirectory("/home")).toBe("/");
  expect(parentDirectory("/home/wta")).toBe("/home");
});
