// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { URL as FileURL } from "node:url";
import type { CapabilityCatalogEntry } from "@huhu/contracts";
import { Badge } from "@huhu/ui";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ToolPolicyCatalog } from "../src/ui/ToolPolicyCatalog.js";

vi.mock("@huhu/workbench", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@huhu/workbench")>()),
  useEngine: () => ({}),
  useQueryClient: () => ({}),
}));

test("工具目录的来源与风险标签保留完整文字和提示，普通徽标不截断", () => {
  const source = "catalog-with-a-very-long-source-name";
  const entry: CapabilityCatalogEntry = {
    name: "catalog.inspect",
    plugin: source,
    title: "查看",
    scope: "read",
    input: {},
    output: {},
    description: "查看当前项目",
    exposable: true,
    availability: "active",
    individualExposure: true,
    selected: true,
    exposed: true,
  };
  const html = renderToStaticMarkup(
    <>
      <ToolPolicyCatalog
        entries={[entry]}
        catalogFailed={false}
        policy={undefined}
        restriction={undefined}
        onInspect={() => {}}
        external={undefined}
        externalFailed={false}
        externalWritable={false}
        sources={[]}
        service="closed"
        sourceFilter={[]}
        onSourceFilter={() => {}}
      />
      <Badge data-testid="plain">普通徽标</Badge>
    </>,
  );
  const style = document.createElement("style");
  style.textContent = readFileSync(
    new FileURL("../../../packages/ui/src/styles/components/core.css", import.meta.url),
    "utf8",
  );
  const host = document.createElement("div");
  host.append(...new DOMParser().parseFromString(html, "text/html").body.childNodes);
  document.head.append(style);
  document.body.append(host);
  try {
    const badges = [...host.querySelectorAll<HTMLElement>('[data-testid="cap-row"] .hu-badge')];
    expect(badges.map((badge) => badge.textContent)).toEqual([source, "逐项开放"]);
    for (const badge of badges) {
      const label = badge.querySelector<HTMLElement>("span[title]")!;
      expect(label.title).toBe(badge.textContent);
      expect(getComputedStyle(badge).maxInlineSize).toBe("100%");
      expect(getComputedStyle(label).textOverflow).toBe("ellipsis");
      expect(getComputedStyle(label).whiteSpace).toBe("nowrap");
      expect(getComputedStyle(label).overflow).toBe("hidden");
    }
    const plain = host.querySelector('[data-testid="plain"]')!;
    expect(plain.childElementCount).toBe(0);
    expect(getComputedStyle(plain).maxInlineSize).not.toBe("100%");
  } finally {
    host.remove();
    style.remove();
  }
});
