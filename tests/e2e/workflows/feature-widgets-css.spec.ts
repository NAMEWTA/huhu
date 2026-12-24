import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test } from "@playwright/test";

const artifact = process.env["HUHU_U0_DESKTOP_APP"];
test.skip(!artifact, "需要同一产品桌面与Web真实构建");

test("A14 私有数据表、步骤、滑动行、目录和图片CSS不进入三个真实根入口", async ({}, info) => {
  const markers = [
    ".hu-data-table-root",
    ".hu-step-flow",
    ".hu-swipe-categories",
    ".hu-swipe-row-scroller",
    ".hu-master-detail",
    ".hu-collapsible-header",
  ];
  const shared = [".hu-table", ".hu-sortable-list", ".hu-settings-row", ".hu-collapsible-row[data-collapse-finished]"];
  for (const root of [
    path.join(artifact!, "out/renderer"),
    path.resolve(artifact!, "../web/dist"),
    path.resolve(artifact!, "../web/out/standalone"),
  ]) {
    const manifest = JSON.parse(readFileSync(path.join(root, "renderer-assets.json"), "utf8")) as {
      files: Record<string, { required: boolean; size: number }>;
    };
    const found = new Map<string, Map<string, boolean>>();
    for (const [file, meta] of Object.entries(manifest.files)) {
      if (!file.endsWith(".css")) continue;
      postcss.parse(readFileSync(path.join(root, file), "utf8")).walkRules((rule) => {
        const selectors = rule.selectors.map((s) => s.replace(/\s+/g, " ").trim());
        for (const marker of [...markers, ...shared]) {
          if (!selectors.includes(marker)) continue;
          let files = found.get(marker);
          if (!files) found.set(marker, (files = new Map()));
          files.set(file, meta.required);
        }
      });
    }
    for (const marker of markers) {
      const files = found.get(marker);
      expect(files?.size, root + " " + marker).toBe(1);
      expect([...files!.values()]).toEqual([false]);
    }
    for (const marker of shared) {
      expect([...(found.get(marker)?.values() ?? [])], root + " " + marker).toContain(true);
    }
    await info.attach("widget-css-" + path.basename(root), {
      contentType: "application/json",
      body: JSON.stringify(
        Object.fromEntries([...found].map(([selector, files]) => [selector, Object.fromEntries(files)])),
      ),
    });
  }
});
