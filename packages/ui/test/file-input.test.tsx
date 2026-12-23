// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FileInput } from "../src/index.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();

  vi.unstubAllGlobals();
});

test("文件选择保留原生表单和标签，支持多选、取消与重置", async () => {
  await act(() =>
    root.render(
      <form>
        <label htmlFor="upload">导入附件</label>
        <FileInput id="upload" multiple accept=".json" required />
      </form>,
    ),
  );
  const field = host.querySelector("input")!;
  const name = host.querySelector(".hu-file-name")!;
  expect(field.type).toBe("file");
  expect(field.labels?.[0]?.textContent).toBe("导入附件");
  expect(field.multiple).toBe(true);
  expect(field.accept).toBe(".json");
  expect(field.validity.valueMissing).toBe(true);
  const files = [new File(["{}"], "业务日历.json")];
  Object.defineProperty(field, "files", { get: () => files });
  const change = () =>
    act(() => {
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
  await change();
  expect(name.textContent).toBe("业务日历.json");
  expect(field.title).toBe("业务日历.json");
  await act(() => {
    field.dispatchEvent(new Event("cancel", { bubbles: true }));
  });
  expect(name.textContent).toBe("业务日历.json");
  files.push(new File(["{}"], "归档.json"));
  await change();
  expect(name.textContent).toBe("已选择 2 个文件");
  await act(async () => {
    field.form!.reset();
    files.length = 0;
  });
  expect(name.textContent).toBe("未选择文件");
});
test("同步清空后同一份文件可重选，禁用沿用原生属性", async () => {
  const selected: string[] = [];
  const render = (disabled = false) =>
    act(() =>
      root.render(
        <FileInput
          disabled={disabled}
          onChange={(e) => {
            selected.push(e.currentTarget.files![0]!.name);
            e.currentTarget.value = "";
            files.length = 0;
          }}
        />,
      ),
    );
  const files: File[] = [];
  await render();
  const input = host.querySelector("input")!;
  Object.defineProperty(input, "files", { get: () => files });
  for (let i = 0; i < 2; i++) {
    files.push(new File(["{}"], "test.json"));
    await act(() => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(input.title).toBe("选择文件");
  }
  expect(selected).toEqual(["test.json", "test.json"]);
  await render(true);
  expect(input.disabled).toBe(true);
});
