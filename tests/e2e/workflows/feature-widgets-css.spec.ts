import { readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { expect, test, type TestInfo } from "@playwright/test";
import { workbenchBuildRoot } from "../helpers/launch.js";

test("A14 私有数据表、步骤、滑动行、目录和图片CSS不进入三个真实根入口", async () => {
  const info = test.info();
  const markers = [
    ".hu-data-table-root",
    ".hu-resize-handle",
    ".hu-step-flow",
    ".hu-swipe-categories",
    ".hu-swipe-row-scroller",
    ".hu-master-detail",
    "::view-transition-group(*.hu-shared-image)",
  ];
  const shared = [
    ".hu-entry-input[data-entry]",
    ".hu-virtual-row-groups",
    ".hu-settings-stack",
    ".hu-tabstrip[data-orientation=vertical]",
    ".hu-motion-reveal",
    ".hu-form-surface",
    ".hu-form-grid:has(>.hu-form-aside)",
    ".hu-form-advanced",
    ".hu-copy-feedback",
    ".hu-modal[data-form-width=wide]",
    ".hu-page-body",
    ".hu-anchored-popover",
    ".hu-anchored-surface",
    ".hu-action-menu",
    ".hu-slide-drawer",
    ".hu-table",
    ".hu-sortable-list",
    ".hu-settings-row",
    ".hu-collapsible-row[data-collapse-finished]",
    ".hu-system-pane-search .hu-search-box",
    "dialog.hu-modal[data-dialog-layout=detail-drawer]",
    ".hu-metric-cell",
    ".hu-segmented.hu-compact-tabs",
  ];
  await verifyCssOwners(markers, shared, info);
});

test("A14 日期表单、时钟、MonthCalendar和触摸几何不进入三个真实根入口", async () => {
  const info = test.info();
  const ownership = await verifyCssOwners(
    [
      ".hu-date-control",
      ".hu-date-box",
      ".hu-date-time-layout",
      ".hu-time-arc",
      ".hu-schedule-summary",
      ".hu-month-calendar th",
      ".hu-calendar-scroll",
      ".hu-dashboard",
      ".hu-dashboard-grid",
      ".hu-dashboard-card-controls",
      ".hu-dashboard-drop-preview",
      ".react-grid-layout",
      ...systemStyles.flatMap(({ marker, extra }) => [marker, ...extra]),
      ...homeMarkers,
      ...dashboardPluginStyles.flatMap(({ widgetMarker, pageMarker }) => [widgetMarker, pageMarker]),
    ],
    [
      ".hu-date-box:has(:focus-visible)",
      ".hu-date-popup[role=dialog]",
      ".hu-view-content",
      ".hu-module-layout",
      ".hu-select",
    ],
    info,
  );
  await verifyCalendarGraphBoundary(ownership, info);
});

async function verifyCssOwners(markers: string[], shared: string[], info: TestInfo): Promise<CssOwnership> {
  const ownership: CssOwnership = new Map();
  for (const [host, root] of [
    ["desktop", path.join(workbenchBuildRoot, "out/renderer")],
    ["dual-web", path.resolve(workbenchBuildRoot, "../web/dist")],
    ["standalone-web", path.resolve(workbenchBuildRoot, "../web/out/standalone")],
  ] as const) {
    const manifest = JSON.parse(readFileSync(path.join(root, "renderer-assets.json"), "utf8")) as {
      files: Record<string, { required: boolean; size: number }>;
    };
    const found = new Map<string, Map<string, boolean>>();
    for (const [file, meta] of Object.entries(manifest.files)) {
      if (!file.endsWith(".css")) continue;
      postcss.parse(readFileSync(path.join(root, file), "utf8")).walkRules((rule) => {
        // Minifiers can remove quotes around identifier-valued attribute
        // selectors without changing ownership.
        const selectors = rule.selectors.map((s) =>
          s
            .replace(/\s+/g, " ")
            .replace(/="([a-z][a-z-]*)"/g, "=$1")
            .trim(),
        );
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
    const graphPath =
      host === "standalone-web"
        ? path.resolve(workbenchBuildRoot, "../web/out/renderer-graph/renderer-graph.json")
        : path.join(workbenchBuildRoot, "out/renderer-graph/renderer-graph.json");
    const { graph } = JSON.parse(readFileSync(graphPath, "utf8")) as { graph: RendererGraph };
    verifyCommonSkin(host, graph, manifest.files, found, shared);
    ownership.set(root, found);
    await info.attach("widget-css-" + host, {
      contentType: "application/json",
      body: JSON.stringify(
        Object.fromEntries([...found].map(([selector, files]) => [selector, Object.fromEntries(files)])),
      ),
    });
  }
  return ownership;
}

const commonSkin = {
  ".hu-entry-input[data-entry]": ["feature", "workbench-module-fields"],
  ".hu-virtual-row-groups": ["feature", "workbench-module-page-content"],
  ".hu-settings-stack": ["feature", "workbench-settings-groups"],
  ".hu-tabstrip[data-orientation=vertical]": ["feature", "workbench-module-tab-layouts"],
  ".hu-motion-reveal": ["feature", "workbench-module-motion"],
  ".hu-form-surface": ["feature", "workbench-form-surface"],
  ".hu-form-grid:has(>.hu-form-aside)": ["feature", "workbench-form-surface"],
  ".hu-form-advanced": ["feature", "workbench-form-surface"],
  ".hu-copy-feedback": ["feature", "workbench-copy-feedback"],
  ".hu-modal[data-form-width=wide]": ["feature", "workbench-detail-controls"],
  ".hu-page-body": ["feature", "workbench-page-body"],
  ".hu-system-pane-search .hu-search-box": ["feature", "workbench-system-tools"],
  "dialog.hu-modal[data-dialog-layout=detail-drawer]": ["feature", "workbench-preview-drawer"],
  ".hu-metric-cell": ["feature", "workbench-dashboard-controls"],
  ".hu-segmented.hu-compact-tabs": ["feature", "workbench-note-tabs"],
  ".hu-anchored-popover": ["access", "workbench-overlays"],
  ".hu-anchored-surface": ["access", "workbench-overlays"],
  ".hu-action-menu": ["access", "workbench-overlays"],
  ".hu-slide-drawer": ["workspace", "workbench-workspace-popovers"],
  ".hu-table": ["feature", "workbench-tables"],
  ".hu-sortable-list": ["feature", "workbench-reorder"],
  ".hu-settings-row": ["workspace", "workbench-workspace-settings"],
  ".hu-collapsible-row[data-collapse-finished]": ["feature", "workbench-collapsible-rows"],
  ".hu-date-box:has(:focus-visible)": ["access", "workbench-control-surfaces"],
  ".hu-date-popup[role=dialog]": ["access", "workbench-overlays"],
  ".hu-module-layout": ["workspace", "workbench-workspace-page-content"],
  ".hu-view-content": ["workspace", "workbench-workspace-settings"],
  ".hu-select": ["workspace", "workbench-workspace-inputs"],
} as const;

/** Check the actual client import, source module and emitted CSS, not a filename prefix or optional flag alone. */
function verifyCommonSkin(
  host: string,
  graph: RendererGraph,
  files: Record<string, { required: boolean }>,
  found: Map<string, Map<string, boolean>>,
  markers: readonly string[],
) {
  const unique = (source: string) => {
    const matches = Object.keys(graph).filter((name) => graph[name]!.modules.includes(source));
    expect(matches, host + " unique " + source).toHaveLength(1);
    return matches[0]!;
  };
  const boot = unique(host === "desktop" ? "apps/desktop/src/renderer/main.tsx" : "apps/web/src/main.tsx");
  const access = unique("packages/workbench-app/src/access-skin.tsx");
  const workspace = unique("packages/workbench-app/src/workspace-skin.ts");
  const feature = unique("packages/workbench-app/src/feature-skin.ts");
  const eager = new Set<string>();
  function visit(name: string) {
    if (eager.has(name)) return;
    eager.add(name);
    for (const next of graph[name]?.imports ?? []) visit(next);
  }
  visit(boot);
  expect(eager.has(access), host + " startup must load the real access skin").toBe(true);
  expect(eager.has(feature), host + " feature skin must not be on the access path").toBe(false);
  expect(eager.has(workspace), host + " workspace skin must not be on the access path").toBe(false);
  expect(
    [...eager].some((name) => graph[name]?.dynamicImports.includes(workspace)),
    host + " workspace reveal",
  ).toBe(true);
  for (const marker of markers) {
    const contract = commonSkin[marker as keyof typeof commonSkin];
    expect(contract, host + " source-owned skin marker " + marker).toBeDefined();
    const [scope, group] = contract;
    const required = scope === "access";
    const owner = required ? access : scope === "feature" ? feature : workspace,
      other = required ? workspace : access;
    const entries = [...(found.get(marker) ?? [])];
    expect(entries, host + " unique shipped owner " + marker).toHaveLength(1);
    const [file, flag] = entries[0]!;
    expect(flag, host + " manifest flag " + marker).toBe(required);
    expect(files[owner]?.required, host + " matching owner flag " + marker).toBe(required);
    expect(graph[owner]!.modules, host + " source group " + marker).toContain(
      "packages/ui/src/styles/style-parts/" + group + ".css",
    );
    expect(graph[owner]!.assets, host + " direct CSS edge " + marker).toContain(file);
    expect(graph[other]!.assets, host + " unrelated skin must not prepay " + marker).not.toContain(file);
  }
}

const dashboardPluginStyles = [
  {
    plugin: "notes",
    widgetMarker: ".notes-home-widget-list",
    pageMarker: ".notes-create-form",
    pageSource: "NotesModule",
  },
  {
    plugin: "tasks",
    widgetMarker: ".tasks-home-widget-row",
    pageMarker: ".tasks-detail-subsection",
    pageSource: "TasksModule",
  },
] as const;
const homeMarkers = [".shell-timer-display", ".shell-habit-row", ".shell-activity-marker"] as const;
const systemStyles = [
  {
    marker: ".shell-storage-symbol",
    extra: [".hu-storage-local-tabs .hu-segmented-alt"],
    source: "packages/workbench/src/settings/StoragePage.tsx",
  },
  { marker: ".shell-source-link-list", extra: [], source: "packages/workbench/src/settings/AboutPage.tsx" },
  {
    marker: ".shell-capability-tester",
    extra: [".shell-desktop-action-grid", ".shell-plugin-large-icon"],
    source: "packages/workbench/src/gateway/GatewayModule.tsx",
  },
  { marker: ".shell-plugin-mini-icon", extra: [], source: "packages/workbench/src/plugins/PluginCenterModule.tsx" },
  { marker: ".shell-metric-grid", extra: [], source: "packages/workbench/src/settings/VaultPage.tsx" },
] as const;

type RendererChunk = { modules: string[]; imports: string[]; dynamicImports: string[]; assets: string[] };
type RendererGraph = Record<string, RendererChunk>;
type CssOwnership = Map<string, Map<string, Map<string, boolean>>>;

/** Verify real emitted entry -> imports/assets edges, not a filename heuristic. */
async function verifyCalendarGraphBoundary(ownership: CssOwnership, info: TestInfo) {
  const projections = [
    {
      kind: "dual",
      graphPath: path.join(workbenchBuildRoot, "out/renderer-graph/renderer-graph.json"),
      roots: [
        ["desktop", path.join(workbenchBuildRoot, "out/renderer")],
        ["dual-web", path.resolve(workbenchBuildRoot, "../web/dist")],
      ],
    },
    {
      kind: "standalone-web",
      graphPath: path.resolve(workbenchBuildRoot, "../web/out/renderer-graph/renderer-graph.json"),
      roots: [["standalone-web", path.resolve(workbenchBuildRoot, "../web/out/standalone")]],
    },
  ] as const;
  for (const { kind, graphPath, roots } of projections) {
    const { graph } = JSON.parse(readFileSync(graphPath, "utf8")) as { graph: RendererGraph };
    const owners = (source: string) =>
      Object.entries(graph)
        .filter(([, chunk]) => chunk.modules.includes(source))
        .map(([name]) => name);
    const owner = (source: string) => {
      const names = owners(source);
      expect(names, kind + " " + source).toHaveLength(1);
      return names[0]!;
    };
    const explorer = owner("plugins/notes/src/ui/NoteExplorer.tsx");
    const calendar = owner("packages/ui/src/components/MonthCalendar.tsx");
    const fields = owner("packages/ui/src/components/DateFields.tsx");
    const clock = owner("packages/ui/src/components/TimeArc.tsx");
    const calendarEntries = owners("packages/ui/src/month-calendar.ts");
    const formsEntries = owners("packages/ui/src/date-controls.ts");
    expect(calendarEntries.length, kind + " multiple month calendar entry owners").toBeLessThanOrEqual(1);
    expect(formsEntries.length, kind + " multiple date form entry owners").toBeLessThanOrEqual(1);

    // The same importedCss/importedAssets edges are captured in renderer-graph-plugin.ts
    // and traversed when projecting a host. Follow only static imports/assets here,
    // never dynamic imports belonging to unrelated lazy screens.
    function staticClosure(entry: string, includeAssets = false) {
      const seen = new Set<string>();
      function collect(name: string) {
        if (seen.has(name)) return;
        seen.add(name);
        const chunk = graph[name];
        for (const dependency of chunk?.imports ?? []) collect(dependency);
        if (includeAssets) for (const asset of chunk?.assets ?? []) collect(asset);
      }
      collect(entry);
      return seen;
    }
    const boot = staticClosure(owner("packages/workbench-app/src/workbench.tsx"));
    const systemEdges = [...new Set([...boot].flatMap((name) => graph[name]?.dynamicImports ?? []))];
    const systemRoutes = systemStyles.map(({ source, marker, extra }) => {
      const module = owner(source);
      expect(boot.has(module), kind + " skipped system page in static boot path: " + source).toBe(false);
      const entries = systemEdges.filter((candidate) => staticClosure(candidate).has(module));
      expect(entries.length, kind + " shell has a real dynamic edge to " + source).toBeGreaterThan(0);
      return { module, marker, extra, entries };
    });
    const home = owner("packages/workbench/src/home/HomeModule.tsx");
    const homeEdges = systemEdges.filter((candidate) => staticClosure(candidate).has(home));
    expect(boot.has(home), kind + " the real dashboard is not a static boot dependency").toBe(false);
    expect(homeEdges.length, kind + " the host has a real route to Home").toBeGreaterThan(0);
    const editing = owner("packages/workbench/src/home/DashboardGridHelp.tsx");
    const editEdges = homeEdges.flatMap((entry) =>
      [...staticClosure(entry)].flatMap((name) =>
        (graph[name]?.dynamicImports ?? []).filter((target) => staticClosure(target).has(editing)),
      ),
    );
    expect(editEdges.length, kind + " grid controls are reachable from Home").toBeGreaterThan(0);
    const normalNotes = staticClosure(explorer);
    expect(normalNotes.has(calendar), kind + " ordinary Notes must not prepay the daily calendar").toBe(false);
    const deferredEdges = [...new Set([...normalNotes].flatMap((name) => graph[name]?.dynamicImports ?? []))];
    const dailyEntries = deferredEdges.filter((name) => staticClosure(name).has(calendar));
    expect(dailyEntries.length, kind + " daily calendar dynamic edge").toBeGreaterThan(0);
    const formEntry = formsEntries[0] ?? fields;
    const formCode = staticClosure(formEntry);
    expect(formCode.has(fields), kind + " date fields entry").toBe(true);
    expect(formCode.has(clock), kind + " date controls entry must reach TimeArc").toBe(true);
    expect(formCode.has(calendar), kind + " date fields must not pull the month calendar").toBe(false);

    const formAssets = staticClosure(formEntry, true);
    const normalAssets = staticClosure(explorer, true);
    for (const entry of dailyEntries) {
      const daily = staticClosure(entry);
      // A pure re-export shim can be elided by the bundler. If it is emitted,
      // require the real dynamic entry to reach it as well as the component.
      for (const shim of calendarEntries) expect(daily.has(shim), kind + " month calendar entry").toBe(true);
      expect(daily.has(fields), kind + " simple calendar must not import date forms").toBe(false);
      expect(daily.has(clock), kind + " simple calendar must not import TimeArc").toBe(false);
    }
    for (const [host, root] of roots) {
      const manifest = JSON.parse(readFileSync(path.join(root, "renderer-assets.json"), "utf8")) as {
        files: Record<string, { required: boolean }>;
      };
      for (const name of new Set([calendar, fields, clock, formEntry, ...dailyEntries]))
        expect(manifest.files[name]?.required, host + " " + name).toBe(false);

      const found = ownership.get(root);
      expect(found, host + " CSS ownership results").toBeDefined();
      const cssFile = (marker: string) => {
        const files = found!.get(marker);
        expect(files?.size, host + " " + marker).toBe(1);
        return [...files!.keys()][0]!;
      };
      const dashboardCss = cssFile(".hu-dashboard");
      expect(manifest.files[home]?.required, host + " Home is a destination, not a login dependency").toBe(false);
      expect(normalAssets.has(dashboardCss), host + " direct Notes cannot statically require dashboard geometry").toBe(
        false,
      );
      for (const edge of homeEdges)
        expect(staticClosure(edge, true).has(dashboardCss), host + " Home immediately requires its geometry").toBe(
          true,
        );
      for (const edge of homeEdges) {
        expect(staticClosure(edge, true).has(cssFile(".hu-dashboard-grid")), host + " first grid layout").toBe(true);
        expect(staticClosure(edge).has(editing), host + " editing code in read-only grid").toBe(false);
      }
      for (const marker of [".hu-dashboard-card-controls", ".hu-dashboard-drop-preview", ".react-grid-layout"]) {
        const style = cssFile(marker);
        for (const edge of homeEdges)
          expect(staticClosure(edge, true).has(style), host + " early " + marker).toBe(false);
        for (const edge of editEdges)
          expect(staticClosure(edge, true).has(style), host + " editing requires " + marker).toBe(true);
      }
      for (const marker of homeMarkers) {
        const style = cssFile(marker);
        expect(normalAssets.has(style), host + " ordinary Notes acquired " + marker).toBe(false);
        for (const edge of homeEdges)
          expect(staticClosure(edge, true).has(style), host + " Home must reveal " + marker).toBe(true);
      }
      const dynamicTargets = [...new Set(Object.values(graph).flatMap((chunk) => chunk.dynamicImports))];
      for (const { plugin, widgetMarker, pageMarker, pageSource } of dashboardPluginStyles) {
        const prefix = "plugins/" + plugin + "/src/ui/";
        const widget = owner(prefix + "HomeWidget.tsx");
        const page = owner(prefix + pageSource + ".tsx");
        const widgetCss = cssFile(widgetMarker),
          pageCss = cssFile(pageMarker);
        expect(widgetCss, host + " full module CSS is not a Home widget dependency").not.toBe(pageCss);
        const widgets = dynamicTargets.filter(
          (edge) => staticClosure(edge).has(widget) && !staticClosure(edge).has(page),
        );
        const pages = dynamicTargets.filter(
          (edge) => staticClosure(edge).has(page) && !staticClosure(edge).has(widget),
        );
        expect(widgets.length, host + ":" + plugin + " widget entries").toBeGreaterThan(0);
        expect(pages.length, host + ":" + plugin + " module entries").toBeGreaterThan(0);
        for (const edge of widgets) {
          const files = staticClosure(edge, true);
          expect(files.has(widgetCss)).toBe(true);
          expect(files.has(pageCss)).toBe(false);
        }
        for (const edge of pages) {
          const files = staticClosure(edge, true);
          expect(files.has(pageCss)).toBe(true);
          expect(files.has(widgetCss)).toBe(false);
        }
      }
      const formMarkers = [
        ".hu-date-control",
        ".hu-date-box",
        ".hu-date-time-layout",
        ".hu-time-arc",
        ".hu-schedule-summary",
      ];
      const formCss = [...new Set(formMarkers.map(cssFile))];
      const monthCss = cssFile(".hu-month-calendar th");
      const geometryCss = cssFile(".hu-calendar-scroll");
      for (const file of [...formCss, geometryCss])
        expect(formAssets.has(file), host + " date form entry must actually reach " + file).toBe(true);
      expect(formAssets.has(monthCss), host + " date form must not prepay the month CSS").toBe(false);
      expect(normalAssets.has(monthCss), host + " ordinary Notes must not prepay the month CSS").toBe(false);
      for (const entry of dailyEntries) {
        const dailyAssets = staticClosure(entry, true);
        for (const file of [monthCss, geometryCss])
          expect(dailyAssets.has(file), host + " daily entry must actually reach " + file).toBe(true);
        for (const file of formCss)
          expect(dailyAssets.has(file), host + " daily entry must not prepay date form CSS " + file).toBe(false);
      }
      const systemPages = systemRoutes.map(({ marker, module, entries, extra }) => {
        const css = cssFile(marker);
        const owned = [css, ...extra.map(cssFile)];
        for (const file of [css, module, ...entries])
          expect(manifest.files[file]?.required, host + " " + file).toBe(false);
        for (const entry of entries)
          for (const asset of owned)
            expect(staticClosure(entry, true).has(asset), host + " page must load " + marker).toBe(true);
        for (const other of systemRoutes) {
          if (other.marker === marker) continue;
          for (const entry of other.entries)
            for (const asset of owned) {
              expect(
                staticClosure(entry, true).has(asset),
                host + " unrelated system page " + other.marker + " loads " + marker,
              ).toBe(false);
            }
        }
        return { marker, module, entries, css };
      });
      await info.attach("calendar-graph-" + host, {
        contentType: "application/json",
        body: JSON.stringify({
          explorer,
          calendar,
          fields,
          clock,
          formEntry,
          dailyEntries,
          formCss,
          monthCss,
          geometryCss,
          systemPages,
          ordinaryNotesAlsoUsesDateForms: formCss.some((file) => normalAssets.has(file)),
        }),
      });
    }
  }
}
