// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { URL as FileURL } from "node:url";
import { expect, test } from "vitest";

const source = (name: string) => readFileSync(new FileURL(`../src/ui/${name}`, import.meta.url), "utf8");
const lines = (text: string) => (text.match(/\n/g) ?? []).length;

test("A20 FilesPanel has actual dedicated renderer and dialog owners, all below the 950 LF ceiling", () => {
  const controller = source("FilesPanel.tsx");
  expect(lines(controller)).toBeLessThanOrEqual(950);
  expect(controller).toContain('from "./FilePanelView.js"');
  expect(controller).toContain('from "./FilePanelDialogs.js"');
  expect(controller).toContain("<FilePanelView");
  expect(controller).toContain("<FilePanelDialogs");
  for (const name of ["FilePanelView.tsx", "FilePanelDialogs.tsx", "file-panel-contract.ts"])
    expect(lines(source(name))).toBeLessThanOrEqual(950);
  expect(source("FilePanelView.tsx")).toContain("export function FilePanelView(");
  expect(source("FilePanelDialogs.tsx")).toContain("export function FilePanelDialogs<");
});
