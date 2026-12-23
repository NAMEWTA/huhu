import { expect, test } from "vitest";
import { COLUMN_WIDTHS, MIDDLE_MIN, readColumnWidths, resolveColumns, tierOf } from "../src/ui/columns.js";

const standard = { sidebar: 220, detail: 400 };

test("按容器宽度分三档：≥980 三栏，680–979 左树加列表/详情，更窄单栏", () => {
  expect([1400, 980, 979, 680, 679, 320].map(tierOf)).toEqual(["wide", "wide", "mid", "mid", "narrow", "narrow"]);
});

test("三栏默认 220 / 400，中栏始终不小于 320，右栏先让位", () => {
  expect(
    resolveColumns({ width: 1400, trackWidth: 0, sidebarHidden: false, hasDetail: true, chosen: standard }),
  ).toMatchObject({ sidebar: 220, detail: 400 });
  const tight = resolveColumns({
    width: 980,
    trackWidth: 0,
    sidebarHidden: false,
    hasDetail: true,
    chosen: { sidebar: 400, detail: 600 },
  });
  expect(980 - tight.sidebar - tight.detail).toBeGreaterThanOrEqual(MIDDLE_MIN);
  expect(tight.detail).toBeGreaterThanOrEqual(COLUMN_WIDTHS.detail.min);
  expect(tight.sidebar).toBeGreaterThanOrEqual(COLUMN_WIDTHS.sidebar.min);
});

test("收起左栏或没有详情时不占位，另一栏回到用户选择的宽度", () => {
  const chosen = { sidebar: 300, detail: 500 };
  expect(resolveColumns({ width: 1200, trackWidth: 0, sidebarHidden: true, hasDetail: true, chosen })).toMatchObject({
    sidebar: 0,
    detail: 500,
  });
  expect(resolveColumns({ width: 1200, trackWidth: 0, sidebarHidden: false, hasDetail: false, chosen })).toMatchObject({
    sidebar: 300,
    detail: 0,
  });
});

test("只为显示的分隔轨预留实测宽度，980px 三栏的上限仍留足 320px 中栏", () => {
  const layout = {
    width: 980,
    trackWidth: 44,
    sidebarHidden: false,
    hasDetail: true,
    chosen: { sidebar: 400, detail: 600 },
  };
  expect(resolveColumns(layout)).toEqual({ sidebar: 252, sidebarMax: 252, detail: 320, detailMax: 320 });
  expect(resolveColumns({ ...layout, sidebarHidden: true })).toMatchObject({ sidebar: 0, detail: 600, detailMax: 600 });
  expect(resolveColumns({ ...layout, hasDetail: false })).toMatchObject({ sidebar: 400, sidebarMax: 400, detail: 0 });
  expect(resolveColumns({ ...layout, width: 980.5, trackWidth: 48, chosen: { sidebar: 200, detail: 600 } })).toEqual({
    sidebar: 200,
    sidebarMax: 244,
    detail: 364,
    detailMax: 364,
  });
});

test("栏宽按设备保存，坏数据回到标准宽度并夹进范围", () => {
  const stored = (value: string) => ({ getItem: () => value });
  expect(readColumnWidths(stored(JSON.stringify({ sidebar: 300, detail: 500 })))).toEqual({
    sidebar: 300,
    detail: 500,
  });
  expect(readColumnWidths(stored(JSON.stringify({ sidebar: 10, detail: 9000 })))).toEqual({
    sidebar: 200,
    detail: 600,
  });
  expect(readColumnWidths(stored("not json"))).toEqual(standard);
  expect(readColumnWidths(stored(JSON.stringify({ sidebar: "x" })))).toEqual(standard);
});
