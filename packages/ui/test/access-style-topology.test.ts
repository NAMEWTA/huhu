import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import ts from "typescript";
import { expect, test } from "vitest";
const root = path.resolve(import.meta.dirname, "../../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");
const owners = { ui: "packages/ui/src/styles/", workbench: "packages/workbench/src/shell/" } as const;
function importList(file: string) {
  const list: string[] = [];
  postcss.parse(read(file)).walkAtRules("import", (rule) => {
    const m = /^"([^"]+)"(.*)$/.exec(rule.params);
    if (!m) throw Error("noncanonical import " + file);
    const spec = m[1]!.startsWith(".") ? path.posix.join(path.posix.dirname(file), m[1]!) : m[1]!;
    list.push(spec + m[2]!);
  });
  return list;
}
const loaded = (file: string) =>
  [
    ...read(file).matchAll(
      /import style(\d+) from "@huhu\/(ui|workbench)\/style-parts\/(workbench-[a-z-]+\.css)\?url"/g,
    ),
  ].map((m) => ({
    slot: Number(m[1]),
    owner: m[2] as keyof typeof owners,
    file: owners[m[2] as keyof typeof owners] + "style-parts/" + m[3],
  }));
const a = "packages/workbench-app/src/access-skin.tsx",
  w = "packages/workbench-app/src/workspace-skin.ts";
const originalApp = "packages/workbench-app/src/workbench.tsx";
test("each imported style slot is exported by its owning package", () => {
  const parts = [...loaded(a), ...loaded(w), ...loaded("packages/workbench-app/src/feature-skin.ts")];
  for (const owner of ["ui", "workbench"] as const) {
    const folder = "packages/" + owner + "/";
    const manifest = JSON.parse(read(folder + "package.json"));
    const selected = parts.filter((part) => part.owner === owner);
    expect(selected.length).toBeGreaterThan(0);
    for (const { file } of selected) {
      const specifier = "./style-parts/" + path.posix.basename(file);
      expect(manifest.exports[specifier], specifier).toBe("./" + file.slice(folder.length));
    }
  }
});
test("the authenticated workbench is not a runtime static import while checking a vault or web key", () => {
  for (const [file, pkg, hosted] of [
    ["apps/web/src/main.tsx", "@huhu/workbench-app", "@huhu/workbench-app/workbench-surface"],
    ["apps/desktop/src/renderer/main.tsx", "@huhu/workbench-app/desktop", "@huhu/workbench-app/desktop-surface"],
  ]) {
    const tree = ts.createSourceFile(file!, read(file!), ts.ScriptTarget.Latest, true);
    const direct = tree.statements
      .filter(ts.isImportDeclaration)
      .filter(
        (s) => !s.importClause?.isTypeOnly && ts.isStringLiteral(s.moduleSpecifier) && s.moduleSpecifier.text === pkg,
      );
    expect(direct, file).toHaveLength(0);
    expect(read(file!)).toContain('import("' + hosted + '")');
    expect(read(file!)).toContain('import("@huhu/workbench-app/workspace-skin")');
  }
  expect(read(originalApp)).not.toMatch(/import "@huhu\/(ui\/styles|workbench\/shell)\.css"/);
});
test("gate and workspace install each canonical stylesheet exactly once, in its original order, with its original layer", () => {
  const gate = loaded(a),
    work = loaded(w),
    features = loaded("packages/workbench-app/src/feature-skin.ts");
  const parts = [
    { slot: 0, owner: "ui" as const, file: owners.ui + "style-parts/workbench-appearance.css" },
    ...gate,
    ...work,
    ...features,
  ].sort((l, r) => l.slot - r.slot);
  expect(new Set(parts.map((x) => x.slot)).size).toBe(parts.length);
  expect(gate.map((x) => x.slot)).toEqual([10, 21, 23, 25, 32, 50, 70, 90, 110]);
  expect(work.map((x) => x.slot)).toEqual([19, 26, 31, 35, 40, 55, 58, 60, 77, 80, 100]);
  expect(features.map((x) => x.slot)).toEqual([
    20, 22, 24, 27, 28, 29, 30, 33, 34, 36, 37, 38, 41, 56, 57, 59, 61, 62, 63, 71, 74, 75, 76, 78, 79, 81, 82, 83, 101,
    102,
  ]);
  for (const [owner, original] of [
    ["ui", owners.ui + "index.css"],
    ["workbench", owners.workbench + "shell.css"],
  ] as const) {
    const globallyInstalled = parts.filter((p) => p.owner === owner).flatMap((p) => importList(p.file));
    const canonical = importList(original);
    if (owner === "ui") {
      // Slot 102 imports the same generated source. The host compiler splits its
      // declarations across 0 and 102, tested on both built HTML projections.
      const palette = owners.ui + "themes.generated.css";
      expect(importList(features.find((item) => item.slot === 102)!.file)).toEqual([palette]);
      expect(canonical.filter((file) => file === palette)).toHaveLength(1);
      expect(globallyInstalled).toEqual([...canonical, palette]);
    } else {
      // Public shell.css still exposes every stylesheet. The two notification row styles form one
      // actual feature, in the same order, and no other file may disappear from the real host.
      const dir = "packages/workbench/src/notifications/";
      const notification = [dir + "notice-preview.css", dir + "notification-list.css"];
      const actualOwner = [...read(dir + "NotificationList.tsx").matchAll(/^import "\.\/([^"]+\.css)";/gm)].map(
        (match) => dir + match[1],
      );
      expect(actualOwner).toEqual(notification);
      expect(canonical.filter((f) => notification.includes(f))).toEqual(notification);
      expect(globallyInstalled).toEqual(canonical.filter((f) => !notification.includes(f)));
    }
  }
  const api = JSON.parse(read("packages/workbench-app/package.json")).exports;
  for (const [pkg, name] of [
    [".", "workbench"],
    ["./desktop", "desktop-workbench"],
  ]) {
    const file = read("packages/workbench-app/" + api[pkg!].replace(/^\.\//, ""));
    expect(file).toContain('import "@huhu/ui/styles.css"');
    expect(file).toContain('import "@huhu/workbench/shell.css"');
    expect(file).toContain('export * from "./' + name + '.js"');
  }
  const app = read(a);
  expect(app).toContain('import "@huhu/ui/style-parts/workbench-appearance.css"');
  expect(app).toContain("installWorkbenchUiFonts()");
  const gateFiles = new Set(gate.flatMap((p) => importList(p.file)));
  for (const needed of [
    "btn.css",
    "content-controls.css",
    "field-layout.css",
    "core-interactions.css",
    "overlays.css",
    "feedback.css",
    "window-title-bar.css",
    "workbench-tour.css",
    "dialog-controls.css",
  ])
    expect(
      [...gateFiles].some((f) => f.includes("/" + needed)),
      needed,
    ).toBe(true);
  for (const other of [
    "module-rail.css",
    "tabs.css",
    "system-pane-search.css",
    "record-card.css",
    "settings.css",
    "workspace-page-content.css",
  ])
    expect(
      [...gateFiles].some((f) => f.includes("/" + other)),
      other,
    ).toBe(false);
  const preload = read("scripts/workbench-access-preloads.ts");
  for (const item of gate) expect(preload).toContain(item.file);
  for (const item of [...work, ...features]) expect(preload).not.toContain(item.file);
});

test("首屏布局只装配接入基础规则和工作区实际共享的内容框架", () => {
  const components = owners.ui + "components/";
  const layout = (source: string, rank: number) => {
    const part = loaded(source).find((entry) => entry.slot === rank)!;
    return importList(part.file).map((entry) => path.posix.relative(components, entry));
  };
  expect(layout(a, 10)).toEqual(["global.css layer(components)", "layout-primitives.css"]);
  expect(layout(w, 19)).toEqual(["tw.css layer(components)", "content-frame.css", "panel-card.css"]);
  expect(layout("packages/workbench-app/src/feature-skin.ts", 20)).toEqual(["page-body.css"]);
});

test("workspace dividers load after login and resize handles belong to their own component", () => {
  const ownership = (parts: ReturnType<typeof loaded>, selector: string) =>
    parts.flatMap((part) => {
      const hasSelector = importList(part.file).some((entry) => {
        const file = entry.replace(/ layer\([^)]*\)$/, "");
        let found = false;
        postcss.parse(read(file)).walkRules((rule) => {
          if (rule.selectors.some((value) => value.includes(selector))) found = true;
        });
        return found;
      });
      return hasSelector ? [part.slot] : [];
    });
  for (const selector of [".hu-adjustable-separator", ".hu-resize-handle"]) {
    expect(ownership(loaded(a), selector)).toEqual([]);
    expect(ownership(loaded(w), selector)).toEqual(selector === ".hu-adjustable-separator" ? [31] : []);
    expect(ownership(loaded("packages/workbench-app/src/feature-skin.ts"), selector)).toEqual([]);
  }
  // The former mixed focus-visible declaration still has its independent access owner.
  expect(ownership(loaded(a), "button.hu-control-completion:focus-visible")).toEqual([25]);
});

test("登录、无库和公共工作台不预付通知抽屉、任务勾选、智能体单选或系统资源栏", () => {
  const rules = (entries: ReturnType<typeof loaded>) =>
    entries
      .flatMap((part) => importList(part.file))
      .map((file) => read(file.replace(/ layer\([^)]*\)$/, "")))
      .join("\n");
  const access = rules(loaded(a));
  const workspace = rules(loaded(w));
  for (const selector of [
    ".hu-disclosure > .hu-btn",
    "[data-tree-row]",
    ".hu-switch",
    ".hu-island-grip",
    ".hu-completion-indicator",
    ".hu-changing-count",
    ".hu-combobox-list",
    "[data-content-read]",
    '[data-button-layout="footer-action"]',
    ".hu-radio-choice",
    ".hu-selection-checkbox",
    ".shell-system-resource-list",
    ".hu-quick-entry >",
    ".hu-conflict-resolver",
  ]) {
    expect(access, selector).not.toContain(selector);
    expect(workspace, selector).not.toContain(selector);
  }
  expect(access).toContain('.hu-modal[data-dialog-layout="steps"] > .hu-modal-footer');
  // LaunchPage opens both of its ActionMenus before a vault has been selected.
  for (const selector of [".hu-anchored-popover", ".hu-anchored-surface", ".hu-action-menu", ".hu-action-menu-group"]) {
    expect(access, selector).toContain(selector);
    expect(workspace, selector).not.toContain(selector);
  }
  expect(workspace).toContain(".hu-completion-feedback");
  for (const selector of [
    ".hu-titlebar-search-panel",
    ".hu-drop-actions",
    ".hu-file-input",
    ".hu-crossfade-pane",
    ".hu-page-head",
    ".hu-slide-drawer[data-side=",
    ".hu-search-surface",
  ]) {
    expect(access, selector).not.toContain(selector);
    expect(workspace, selector).toContain(selector);
  }
});

test("首页卡片、笔记标签、排序、系统检索与远程预览各自拥有首次挂载样式", () => {
  const slotsFor = (source: string, selector: string) =>
    loaded(source).flatMap((slot) => {
      const owns = importList(slot.file).some((entry) => {
        let matched = false;
        postcss.parse(read(entry.replace(/ layer\([^)]*\)$/, ""))).walkRules((rule) => {
          if (rule.selectors.some((value) => value.includes(selector))) matched = true;
        });
        return matched;
      });
      return owns ? [slot.slot] : [];
    });
  for (const [selector, slot] of [
    [".hu-entry-input[data-entry]", 29],
    [".hu-native-selection", 29],
    ['.hu-icon-btn[data-row-action="on-interaction"]', 29],
    [".hu-field-help-label", 29],
    [".hu-input-heading", 29],
    [".hu-tw-source-preview", 29],
    [".hu-virtual-row-groups", 30],
    [".hu-search-box > svg", 30],
    [".hu-settings-section > .hu-btn", 30],
    [".hu-code-field", 37],
    [".hu-settings-stack", 37],
    [".hu-form-grid:has(> .hu-form-aside)", 57],
    [".hu-form-advanced", 57],
    ['.hu-tabstrip[data-orientation="vertical"]', 63],
    ['.hu-tabstrip[data-appearance="framed"]', 63],
    [".hu-tabstrip-group", 63],
    [".hu-motion-reveal", 28],
    [".hu-motion-compact-group[hidden]", 28],
    [".hu-motion-count", 28],
    [".hu-form-surface", 57],
    [".hu-copy-feedback", 71],
    [".hu-copy-caption", 71],
    ['[data-form-width="wide"]', 83],
    ['[data-row-appearance="navigation-link"]', 83],
    [".hu-module-versioning .hu-resource-pane", 36],
    [".hu-resource-head .row > strong", 36],
    [".hu-resource-list", 36],
    [".hu-capabilities-toolbar", 38],
    [".hu-system-pane-search .hu-search-box", 38],
    ['[data-dialog-layout="detail-drawer"]', 56],
    [".hu-control-initial", 74],
    [".hu-swipe-row-face:has(", 74],
    [".hu-control-card-action", 75],
    [".hu-sortable-list", 76],
    [".hu-control-action-row:hover", 22],
    [".hu-disclosure > .hu-btn", 22],
    ['[data-button-layout="preview"] > span', 22],
    ['[data-content-link-layout="full-row"]', 22],
    ['.hu-control-content:is([data-content-variant="chip"], [data-content-variant="compact-chip"])', 22],
    ['.hu-control-content[data-content-variant="compact-chip"]', 22],
    ['[data-content-variant="chip"]:where([data-content-tone="accent"])', 22],
    ['[data-content-variant="sample"]', 22],
    ['[data-content-variant="selectable"]', 22],
    ["[data-tree-row]", 24],
    [".hu-switch", 27],
    [".hu-table", 59],
    [".hu-collapsible-row[data-collapse-finished]", 61],
    [".hu-metric-cell", 78],
    ['[data-card-layout="records"]', 78],
    ["[data-edge-light]", 78],
    [".hu-compact-tabs", 79],
    [".hu-row-actions", 79],
  ] as const) {
    expect(slotsFor(a, selector), selector).toEqual([]);
    expect(slotsFor(w, selector), selector).toEqual([]);
    expect(slotsFor("packages/workbench-app/src/feature-skin.ts", selector), selector).toEqual([slot]);
  }
  // 树行有独立的相邻布局，显示与隐藏的过渡仍归模块动效。
  expect(slotsFor("packages/workbench-app/src/feature-skin.ts", ".hu-motion-compact-group")).toEqual([24, 28]);
  for (const selector of [".hu-motion-grid-height", ".hu-motion-transform", ".hu-motion-chevron"])
    expect(slotsFor(w, selector)).toEqual([26]);
  for (const selector of [".hu-empty-icon", ".hu-callout"]) expect(slotsFor(a, selector)).toEqual([70]);
  // 普通链接、卡片指标和导航在模块按钮加载前已可操作。色调和触控尺寸仍排在模块变体之后。
  for (const selector of [
    ":where(.hu-control-content, .hu-control-completion, .hu-control-round-submit)",
    '.hu-control-content[data-content-variant="link"]',
    '.hu-control-content[data-content-variant="property"]',
    '.hu-control-content[data-content-variant="navigation"]',
    '.hu-control-content[data-content-tone="accent"]',
    ".hu-control-content[data-content-variant]",
  ]) {
    expect(slotsFor(a, selector), selector).toEqual([25]);
  }
  for (const selector of [
    ".hu-drop-actions",
    ".hu-mini-empty",
    ".hu-settings-row",
    ".hu-tabstrip-semantics",
    ".hu-segmented-underline",
    '[data-dialog-layout="confirmation"]',
    '[data-dialog-layout="small-form"]',
  ]) {
    expect(slotsFor(w, selector), selector).toHaveLength(1);
  }
});

test("共享标签栏和分段导航保留强制色、触控及工作区尾规的层内顺序", () => {
  const dir = owners.ui + "components/";
  const original = importList(owners.ui + "index.css");
  const first = original.indexOf(dir + "tabs.css layer(components)");
  expect(first).toBeGreaterThan(0);
  expect(original.slice(first, first + 3)).toEqual([
    dir + "tabs.css layer(components)",
    dir + "segmented.css",
    dir + "tab-inputs.css",
  ]);
  for (const file of ["tabs.css", "segmented.css", "tab-inputs.css"]) {
    const body = read(dir + file);
    expect(body.trimEnd().split("\n").length, file).toBeLessThan(400);
    if (file !== "tabs.css") {
      expect(body.split("\n")[0]).toBe("@layer theme, tokens, base, vendor, components, shell, modules;");
      expect(postcss.parse(body).nodes.find((n) => n.type === "atrule" && n.nodes)).toMatchObject({
        name: "layer",
        params: "components",
      });
    }
  }
  const tail = read(dir + "tab-inputs.css");
  const media: string[] = [];
  postcss.parse(tail).walkAtRules("media", (at) => {
    media.push(at.params);
  });
  expect(media).toEqual(["(forced-colors: active)", "(pointer: coarse)", "(pointer: coarse)"]);
  const variants = read(dir + "module-tab-layouts.css");
  const variantMedia: string[] = [];
  postcss.parse(variants).walkAtRules("media", (at) => {
    variantMedia.push(at.params);
  });
  expect(variantMedia).toEqual(["(forced-colors: active)", "(pointer: coarse)"]);
  const selectors = new Set<string>();
  postcss.parse(variants).walkRules((rule) => {
    for (const selector of rule.selectors) selectors.add(selector);
  });
  for (const selector of [
    '.hu-tabstrip[data-orientation="vertical"] .hu-tabstrip-item',
    '.hu-tabstrip[data-orientation="vertical"] .hu-tabstrip-item[data-selected]',
    '.hu-tabstrip[data-appearance="framed"]',
  ])
    expect(selectors, selector).toContain(selector);
  expect(variants).toContain("border-color: Highlight");
  expect(variants).toContain("min-block-size: var(--control-hit-size)");
  expect(tail).toContain("border-block-end: 2px solid Highlight");
  expect(tail).toContain("min-block-size: var(--control-hit-size)");
  expect(tail.indexOf('[data-appearance="workspace"]')).toBeGreaterThan(tail.indexOf("min-block-size:"));
});
