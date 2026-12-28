// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { codeMirrorViews } from "../src/rich/codemirror-view.js";

test("切换属性和预览时共享输入框样式的等待、失败和重试，其他源码入口独立", async () => {
  const sheet = () => document.head.querySelector<HTMLLinkElement>('link[href$="/code-input.css"]')!;
  const first = Promise.withResolvers<void>();
  const load = vi
    .fn()
    .mockImplementationOnce(() => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "/assets/code-input.css";
      document.head.append(link);
      return first.promise;
    })
    .mockResolvedValue(undefined);
  const inputs = codeMirrorViews(load);
  const props = inputs(async () => "property");
  const preview = inputs(async () => "preview");
  const source = codeMirrorViews()(async () => "source");
  const shown = vi.fn();
  const pending = Promise.allSettled([props().then(shown), preview().then(shown)]);
  const broken = sheet();
  try {
    expect(broken).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
    expect(await source()).toBe("source");
    expect(shown).not.toHaveBeenCalled();
    Object.defineProperty(broken, "sheet", { value: { disabled: false } });
    broken.dispatchEvent(new Event("error"));
    first.reject(new Error("input stylesheet blocked"));
    expect((await pending).map((result) => result.status)).toEqual(["rejected", "rejected"]);
    expect(shown).not.toHaveBeenCalled();

    const recovered = Promise.all([preview(), props()]);
    const retry = sheet();
    expect(retry).not.toBe(broken);
    expect(broken.isConnected).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
    Object.defineProperty(retry, "sheet", { value: { disabled: false } });
    retry.dispatchEvent(new Event("load"));
    expect(await recovered).toEqual(["preview", "property"]);
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    sheet()?.remove();
  }
});
