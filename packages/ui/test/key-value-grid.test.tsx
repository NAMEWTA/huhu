// @vitest-environment jsdom
import { act } from "react";
import { expect, test, vi } from "vitest";
import { KeyValueGrid } from "@huhu/ui";
import { renderUi } from "./render-ui.js";

test("元信息使用原生键值语义，截断仅用于显示，单值复制保留完整内容", async () => {
  const value = "0123456789abcdef".repeat(12);
  const writeText = vi.fn().mockResolvedValue(undefined);
  const { host } = await renderUi(
    <KeyValueGrid
      writeText={writeText}
      items={[
        { label: "指纹", value, truncate: true, copyable: true },
        { label: "说明", value: "第一行\n第二行" },
      ]}
    />,
  );
  expect([...host.querySelectorAll("dl dt")].map((term) => term.textContent)).toEqual(["指纹", "说明"]);
  const [fingerprint, description] = host.querySelectorAll("dl dd > span:first-child");
  expect(fingerprint?.textContent).toBe(value);
  expect(fingerprint?.getAttribute("title")).toBe(value);
  expect(fingerprint?.hasAttribute("tabindex")).toBe(false);
  expect(description?.hasAttribute("data-truncate")).toBe(false);
  expect(description?.hasAttribute("tabindex")).toBe(false);
  expect(description?.textContent).toBe("第一行\n第二行");
  expect(host.querySelectorAll("button")).toHaveLength(1);
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="复制指纹"]')!.click());
  expect(writeText).toHaveBeenCalledExactlyOnceWith(value);
});

test("无行内操作的截断长值进入 Tab 顺序，聚焦时可查看完整内容", async () => {
  const value = "projects/".repeat(24) + "清单.md";
  const { host } = await renderUi(<KeyValueGrid items={[{ label: "路径", value, truncate: true }]} />);
  const row = host.querySelector("dd")!;
  const text = row.querySelector<HTMLElement>("span[data-truncate]")!;
  expect(text.tabIndex).toBe(0);
  text.focus();
  expect(document.activeElement).toBe(text);
  expect(row.matches(":focus-within")).toBe(true);
  expect(text.textContent).toBe(value);
  text.blur();
  expect(row.matches(":focus-within")).toBe(false);
});

test("零值不丢失，操作和对应值处于同一行", async () => {
  const action = vi.fn();
  const { host } = await renderUi(
    <KeyValueGrid
      items={[
        {
          label: "调用次数",
          value: 0,
          truncate: true,
          action: (
            <button type="button" onClick={action}>
              查看记录
            </button>
          ),
        },
      ]}
    />,
  );
  const row = host.querySelector("dd")!;
  expect(row.firstChild?.textContent).toBe("0");
  expect(row.querySelector("span")?.hasAttribute("tabindex")).toBe(false);
  await act(() => row.querySelector("button")!.click());
  expect(action).toHaveBeenCalledOnce();
});
