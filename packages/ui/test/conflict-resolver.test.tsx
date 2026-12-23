// @vitest-environment jsdom
import { act } from "react";
import { expect, test, vi } from "vitest";
import { ConflictResolver } from "@huhu/ui";
import { renderUi } from "./render-ui.js";

const fields = [
  { label: "标题", local: "本地标题", latest: "更新后的标题" },
  { label: "说明", local: "第一行\n第二行", latest: "" },
  { label: "负责人", local: "小林", latest: "小林" },
];

test("字段对比仅显示差异，完整草稿的抢救、取消和重提由不同回调负责", async () => {
  const onCancel = vi.fn();
  const onResubmit = vi.fn();
  const onCopy = vi.fn().mockResolvedValue(true);
  const { host } = await renderUi(<ConflictResolver {...{ fields, onCancel, onResubmit, onCopy }} />);
  const table = host.querySelector("table")!;
  expect([...table.querySelectorAll('[scope="col"]')].map((cell) => cell.textContent)).toEqual([
    "字段",
    "本地修改",
    "最新版本",
  ]);
  expect(
    [...table.querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent)),
  ).toEqual([
    ["标题", "本地标题", "更新后的标题"],
    ["说明", "第一行\n第二行", "空值"],
  ]);
  expect(host.querySelector("textarea, pre")).toBeNull();
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="复制本地修改"]')!.click());
  expect(onCopy).toHaveBeenCalledOnce();
  expect(host.querySelector('[role="status"]')?.textContent).toBe("已复制");
  expect(onResubmit).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
  const buttons = [...host.querySelectorAll("button")];
  await act(() => buttons.find((button) => button.textContent === "取消离开")!.click());
  expect(onCancel).toHaveBeenCalledOnce();
  await act(() => buttons.find((button) => button.textContent === "基于最新版本重提")!.click());
  expect(onResubmit).toHaveBeenCalledOnce();
});

test("重提中保留复制入口，拒绝复制不会报告成功或重复提交", async () => {
  const onResubmit = vi.fn();
  const { host } = await renderUi(
    <ConflictResolver fields={fields} loading onCancel={vi.fn()} onCopy={() => false} onResubmit={onResubmit} />,
  );
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="复制本地修改"]')!.click());
  expect(host.querySelector('[role="status"]')?.textContent).toContain("复制失败");
  host.querySelector<HTMLButtonElement>(".hu-btn-primary")!.click();
  expect(onResubmit).not.toHaveBeenCalled();
});
