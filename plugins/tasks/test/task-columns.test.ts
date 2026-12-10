import { expect, test } from "vitest";
import { COLUMN_WIDTHS, MIDDLE_MIN, readColumnWidths, resolveColumns, tierOf } from "../src/ui/columns.js";

const standard = { sidebar: 272, detail: 400 };

test("按容器宽度分三档：≥980 三栏，680–979 左树加列表/详情，更窄单栏", () => {
  expect([1400, 980, 979, 680, 679, 320].map(tierOf)).toEqual(["wide", "wide", "mid", "mid", "narrow", "narrow"]);
});

test("三栏默认 272 / 400，中栏始终不小于 320，右栏先让位", () => {
  expect(resolveColumns({ width: 1400, sidebarHidden: false, hasDetail: true, chosen: standard })).toMatchObject({ sidebar: 272, detail: 400 });
  const tight = resolveColumns({ width: 980, sidebarHidden: false, hasDetail: true, chosen: { sidebar: 400, detail: 600 } });
  expect(980 - tight.sidebar - tight.detail).toBeGreaterThanOrEqual(MIDDLE_MIN);
  expect(tight.detail).toBeGreaterThanOrEqual(COLUMN_WIDTHS.detail.min);
  expect(tight.sidebar).toBeGreaterThanOrEqual(COLUMN_WIDTHS.sidebar.min);
});

test("收起左栏或没有详情时不占位，另一栏回到用户选择的宽度", () => {
  const chosen = { sidebar: 300, detail: 500 };
  expect(resolveColumns({ width: 1200, sidebarHidden: true, hasDetail: true, chosen })).toMatchObject({ sidebar: 0, detail: 500 });
  expect(resolveColumns({ width: 1200, sidebarHidden: false, hasDetail: false, chosen })).toMatchObject({ sidebar: 300, detail: 0 });
});

test("栏宽按设备保存，坏数据回到标准宽度并夹进范围", () => {
  const stored = (value: string) => ({ getItem: () => value });
  expect(readColumnWidths(stored(JSON.stringify({ sidebar: 300, detail: 500 })))).toEqual({ sidebar: 300, detail: 500 });
  expect(readColumnWidths(stored(JSON.stringify({ sidebar: 10, detail: 9000 })))).toEqual({ sidebar: 200, detail: 600 });
  expect(readColumnWidths(stored("not json"))).toEqual(standard);
  expect(readColumnWidths(stored(JSON.stringify({ sidebar: "x" })))).toEqual(standard);
});
