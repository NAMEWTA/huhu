// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { DisplayIgnoreEditor } from "../src/ui/settings/DisplayIgnoreSettings.js";
import type { DisplayRulePreferences } from "@huhu/contracts";

afterEach(cleanup);
const snapshot = (displayIgnore: string, version: string): DisplayRulePreferences => ({
  kind: "displayRules",
  displayIgnore,
  version,
});
const fixture = [
  { path: "out/yes.md", type: "file" as const },
  { path: "out/no.tmp", type: "file" as const },
];

test("冲突和保存错误不覆盖当前草稿；取消及清空明确不自动提交", async () => {
  const write = vi.fn().mockRejectedValueOnce(new Error("fixture denied"));
  const retry = vi.fn();
  const first = snapshot("# old", "one");
  const props = {
    canWrite: true,
    readError: false,
    samples: fixture,
    previewUnavailable: false,
    onSave: write,
    onReload: retry,
  };
  const { rerender } = render(<DisplayIgnoreEditor latest={first} {...props} />);
  const input = screen.getByTestId("notes-display-rules-text") as HTMLTextAreaElement;
  fireEvent.change(input, { target: { value: "*.tmp" } });
  fireEvent.click(screen.getByTestId("notes-display-rules-save"));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("fixture denied"));
  expect(input.value).toBe("*.tmp");
  expect(write).toHaveBeenCalledExactlyOnceWith({
    kind: "displayRules",
    displayIgnore: "*.tmp",
    expectedVersion: "one",
  });
  const concurrent = snapshot("# newer", "two");
  rerender(<DisplayIgnoreEditor latest={concurrent} {...props} />);
  expect(input.value).toBe("*.tmp");
  expect(screen.getByTestId("notes-display-rules-conflict")).toBeTruthy();
  expect((screen.getByTestId("notes-display-rules-save") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByTestId("notes-display-rules-cancel"));
  expect(input.value).toBe("# newer");
  fireEvent.click(screen.getByTestId("notes-display-rules-clear"));
  expect(input.value).toBe("");
  expect(write).toHaveBeenCalledTimes(1);
  rerender(<DisplayIgnoreEditor latest={concurrent} {...props} canWrite={false} readError />);
  expect(input.value).toBe("");
  expect((screen.getByTestId("notes-display-rules-save") as HTMLButtonElement).disabled).toBe(true);
});
test("验证按行报告，当前版本成功保存才确认；预览只统计注入的已授权样本", async () => {
  const first = snapshot("", "one");
  const pending = Promise.withResolvers<DisplayRulePreferences>();
  const write = vi.fn(() => pending.promise);
  const { rerender } = render(
    <DisplayIgnoreEditor
      latest={first}
      canWrite
      readError={false}
      samples={fixture}
      previewUnavailable={false}
      onSave={write}
      onReload={() => {}}
    />,
  );
  const input = screen.getByTestId("notes-display-rules-text") as HTMLTextAreaElement;
  fireEvent.change(input, { target: { value: "../outside" } });
  expect(screen.getByRole("alert").textContent).toContain("第 1 行");
  expect((screen.getByTestId("notes-display-rules-save") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(input, { target: { value: "*.tmp" } });
  expect(screen.getByTestId("notes-display-rules-preview").textContent).toContain("1 / 2");
  fireEvent.click(screen.getByTestId("notes-display-rules-save"));
  expect(screen.getByTestId("notes-display-rules-status").textContent).toBe("保存中");
  const committed = snapshot("*.tmp", "two");
  await act(async () => {
    pending.resolve(committed);
    await pending.promise;
  });
  rerender(
    <DisplayIgnoreEditor
      latest={committed}
      canWrite
      readError={false}
      samples={fixture}
      previewUnavailable={false}
      onSave={write}
      onReload={() => {}}
    />,
  );
  expect(screen.getByTestId("notes-display-rules-status").textContent).toBe("已保存");
  expect(input.value).toBe("*.tmp");
});
