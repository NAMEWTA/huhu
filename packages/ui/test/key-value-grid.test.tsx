// @vitest-environment jsdom
import { act } from "react";
import { expect, test, vi } from "vitest";
import { KeyValueGrid } from "@huhu/ui";
import { renderUi } from "./render-ui.js";

test("元信息使用原生键值语义，截断仅用于显示，单值复制保留完整内容", async () => {
  const value = "0123456789abcdef".repeat(12);
  const writeText = vi.fn().mockResolvedValue(undefined);
  const { host } = await renderUi(<KeyValueGrid writeText={writeText} items={[
    { label: "指纹", value, truncate: true, copyable: true },
    { label: "说明", value: "第一行\n第二行" },
  ]} />);
  expect([...host.querySelectorAll("dl dt")].map((term) => term.textContent)).toEqual(["指纹", "说明"]);
  const [fingerprint, description] = host.querySelectorAll("dl dd > span:first-child");
  expect(fingerprint?.textContent).toBe(value);
  expect(fingerprint?.getAttribute("title")).toBe(value);
  expect(description?.hasAttribute("data-truncate")).toBe(false);
  expect(description?.textContent).toBe("第一行\n第二行");
  expect(host.querySelectorAll("button")).toHaveLength(1);
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="复制指纹"]')!.click());
  expect(writeText).toHaveBeenCalledExactlyOnceWith(value);
});

test("零值不丢失，操作和对应值处于同一行", async () => {
  const action = vi.fn();
  const { host } = await renderUi(<KeyValueGrid items={[
    { label: "调用次数", value: 0, action: <button type="button" onClick={action}>查看记录</button> },
  ]} />);
  const row = host.querySelector("dd")!;
  expect(row.firstChild?.textContent).toBe("0");
  await act(() => row.querySelector("button")!.click());
  expect(action).toHaveBeenCalledOnce();
});
