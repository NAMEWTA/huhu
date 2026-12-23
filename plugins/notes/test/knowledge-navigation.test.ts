import { expect, test } from "vitest";
import {
  navigationProjection,
  pruneCoreReferences,
  type NavigationPage,
} from "../src/engine/knowledge/core-navigation.js";

function entry(n: number): NavigationPage {
  const id = "mem-" + String(n).padStart(8, "0");
  return {
    id,
    path: ".huhu/knowledge/wiki/wiki-" + "a".repeat(24) + "/memories/" + id + ".md",
    title: "港" + n,
    category: "memories",
    summary: "核对决定",
    core: true,
  };
}

test.each([159, 160, 200, 201])("短导航按包含标题和空行的 %i 行整条取舍", (lines) => {
  const pages = Array.from({ length: lines - 2 }, (_, i) => entry(i));
  pages.at(-1)!.pinned = true;
  const result = navigationProjection(pages);
  expect(result.compact).toBe(lines >= 160);
  expect(result.core.split("\n").length - 1).toBe(Math.min(200, lines));
  expect(result.omitted).toBe(Math.max(0, lines - 200));
  expect(result.included[0]).toBe(pages.at(-1));
  expect(result.core).toContain("](memories/" + pages.at(-1)!.id + ".md)");
  expect(navigationProjection([...pages].reverse()).core).toBe(result.core);
  expect(pruneCoreReferences(result.core, new Set([pages.at(-1)!.id]))).not.toContain(pages.at(-1)!.id);
});

test.each([19_999, 20_000, 25_000, 25_001])("UTF-8 预算 %i 字节不截断条目或链接", (size) => {
  const page = entry(1);
  const extra = size - Buffer.byteLength(navigationProjection([page]).core);
  page.title += "湾".repeat(Math.floor(extra / 3)) + "a".repeat(extra % 3);
  const result = navigationProjection([page, page]);
  expect(result.compact).toBe(size >= 20_000);
  expect(result.omitted).toBe(Number(size > 25_000));
  expect(Buffer.byteLength(result.core)).toBe(size <= 25_000 ? size : Buffer.byteLength("# 核心记忆\n\n"));
  expect(result.index).toContain(page.path);
  expect(result.links).toEqual([page.id]);
});

test("one approved inventory produces a complete directory and the ordered core subset", () => {
  const wiki: NavigationPage = {
    id: "wiki-entity",
    title: "铜湾",
    category: "entities",
    path: ".huhu/knowledge/wiki/wiki-" + "a".repeat(24) + "/entities/harbor.md",
  };
  const pinned = { ...entry(4), pinned: true };
  const confirmed = { ...entry(3), confirmed: true };
  const used = { ...entry(2), usage: 8 };
  const remaining = entry(1);
  const result = navigationProjection([wiki, remaining, used, confirmed, pinned, pinned]);
  expect(result.index).toContain(wiki.path);
  expect(result.index).toContain(remaining.path);
  expect(result.links).toHaveLength(5);
  expect(result.included).toEqual([pinned, confirmed, used, remaining]);
  expect(result.core).not.toContain(wiki.path);
});
