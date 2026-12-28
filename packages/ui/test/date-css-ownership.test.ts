import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import ts from "typescript";
import { beforeAll, describe, expect, test } from "vitest";

const workspace = path.resolve(import.meta.dirname, "../../..");
const ui = path.join(workspace, "packages/ui/src");
const workbench = path.join(workspace, "packages/workbench/src");
const css = path.join(ui, "styles");
const layer = "@layer theme, tokens, base, vendor, components, shell, modules;";

function selectors(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return [];
  seen.add(file);
  const root = postcss.parse(readFileSync(file, "utf8"), { from: file });
  const result: string[] = [];
  root.walkRules((rule) => {
    result.push(rule.selector);
  });
  root.walkAtRules("import", (rule) => {
    const target = /^["']([^"']+)["']/.exec(rule.params)?.[1];
    if (target?.startsWith(".")) result.push(...selectors(path.resolve(path.dirname(file), target), seen));
  });
  return result;
}

const owners = [
  {
    entry: "date-controls",
    components: ["DateFields", "TimeArc", "ScheduleSummary"],
    names: [
      "CalendarDateField",
      "DateTimeField",
      "ClockField",
      "CalendarDateRangeField",
      "DateCalendarControl",
      "DateRange",
      "TimeArc",
      "ScheduleSummary",
      "ScheduledInstantField",
    ],
    markers: [".hu-date-control", ".hu-date-box", ".hu-date-time-layout", ".hu-time-arc", ".hu-schedule-summary"],
  },
  {
    entry: "month-calendar",
    components: ["MonthCalendar"],
    names: ["MonthCalendar"],
    markers: [".hu-month-calendar > header", ".hu-month-calendar th"],
  },
];

const syntax = (file: string, text = readFileSync(file, "utf8")) =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "vendor" || entry.name === "node_modules") return [];
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? files(file) : /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}
function from(file: string, text?: string) {
  return syntax(file, text).statements.flatMap((item) => {
    if (
      (!ts.isImportDeclaration(item) && !ts.isExportDeclaration(item)) ||
      !item.moduleSpecifier ||
      !ts.isStringLiteral(item.moduleSpecifier)
    )
      return [];
    return [{ source: item.moduleSpecifier.text, item }];
  });
}

test("date controls and MonthCalendar own their different CSS; shared touch geometry has one source", () => {
  const root = selectors(path.join(css, "index.css"));
  // Higher-specificity shared focus and overlay overrides remain eager.
  expect(root).toContain(".hu-date-box:has(:focus-visible)");
  expect(root).toContain('.hu-date-popup[role="dialog"]');
  expect(root).toContain(".hu-view-content");
  expect(root).toContain(".hu-select");

  const common = path.join(css, "calendar-surface-entry.css");
  expect(readFileSync(common, "utf8").startsWith(layer)).toBe(true);
  for (const marker of [".hu-calendar-scroll", ".hu-calendar-scroll > table"]) {
    expect(root).not.toContain(marker);
    expect(selectors(common)).toContain(marker);
  }

  const publicBarrel = from(path.join(ui, "index.ts")).map(({ source }) => source);
  for (const { entry, components, markers } of owners) {
    const style = path.join(css, entry + "-entry.css");
    expect(readFileSync(style, "utf8").startsWith(layer)).toBe(true);
    for (const marker of markers) {
      expect(root, marker).not.toContain(marker);
      expect(selectors(style), marker).toContain(marker);
    }
    const exported = from(path.join(ui, entry + ".ts")).map(({ source }) => source);
    expect(exported).toContain("./styles/" + entry + "-entry.css");
    expect(exported).toContain("./styles/calendar-surface-entry.css");
    for (const component of components) {
      expect(publicBarrel).not.toContain("./components/" + component + ".js");
      expect(exported).toContain("./components/" + component + ".js");
    }
  }
});

describe("date and plan import boundaries", () => {
  const sources = new Map<string, string>();

  // 冷盘读取逾千份源码与 TypeScript 分析分开计时。保留全目录和带转义的模块名。
  beforeAll(() => {
    const paths = [
      "packages/workbench/src",
      "packages/workbench-app/src",
      "apps/desktop/src/renderer",
      "apps/web/src",
      "plugins",
    ].flatMap((dir) => files(path.join(workspace, dir)));
    for (const file of paths) sources.set(file, readFileSync(file, "utf8"));
  }, 30_000);

  test("no lazy date or automation plan UI is reintroduced through the general workbench/UI barrel", () => {
    const planNames = [
      "AutomationPlanDetail",
      "usePlanSubmission",
      "planFieldApplies",
      "PlanFieldInput",
      "focusPlanField",
      "useAutomationPlanTargetName",
      "AutomationPlanFields",
      "SourcePlanFields",
      "PlanPreviewSave",
    ];
    const workbenchRoot = from(path.join(workbench, "index.ts")).map(({ source }) => source);
    expect(workbenchRoot).not.toContain("./AutomationPlanFields.js");
    expect(workbenchRoot).not.toContain("./PlanPreviewSave.js");
    expect(from(path.join(workbench, "automation-plan-fields.ts")).map(({ source }) => source)).toEqual([
      "./AutomationPlanFields.js",
      "./PlanPreviewSave.js",
    ]);

    const reserved = new Map(
      owners.flatMap(({ entry, names }) => names.map((name) => [name, "@huhu/ui/" + entry] as const)),
    );
    for (const name of planNames) reserved.set(name, "@huhu/workbench/automation-plan-fields");
    const used = new Set<string>();
    for (const [file, text] of sources) {
      for (const { source, item } of from(file, text)) {
        if (
          !ts.isImportDeclaration(item) ||
          !item.importClause?.namedBindings ||
          !ts.isNamedImports(item.importClause.namedBindings)
        )
          continue;
        if (!source.startsWith("@huhu/ui") && !source.startsWith("@huhu/workbench")) continue;
        for (const element of item.importClause.namedBindings.elements) {
          const name = element.propertyName?.text ?? element.name.text;
          const expected = reserved.get(name);
          if (!expected) continue;
          expect(source, file + ":" + name).toBe(expected);
          used.add(expected);
        }
      }
    }
    // MonthCalendar is an actual interactive daily view, not a static import of
    // the unrelated date form or a fake empty capability.
    const explorer = syntax(path.join(workspace, "plugins/notes/src/ui/NoteExplorer.tsx"));
    let calendarImports = 0;
    function visit(element: ts.Node): void {
      const arg = ts.isCallExpression(element) ? element.arguments[0] : undefined;
      if (
        ts.isCallExpression(element) &&
        element.expression.kind === ts.SyntaxKind.ImportKeyword &&
        element.arguments.length === 1 &&
        arg &&
        ts.isStringLiteral(arg) &&
        arg.text === "@huhu/ui/month-calendar"
      )
        calendarImports++;
      ts.forEachChild(element, visit);
    }
    visit(explorer);
    expect(calendarImports).toBe(1);
    expect([...used].sort()).toEqual(["@huhu/ui/date-controls", "@huhu/workbench/automation-plan-fields"]);
  });
});
