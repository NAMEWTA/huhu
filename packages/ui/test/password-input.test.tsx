// @vitest-environment jsdom
import { act, createRef, useState } from "react";
import { expect, test, vi } from "vitest";
import { PasswordInput } from "@huhu/ui";
import { renderUi } from "./render-ui.js";

test("显隐沿用带原生标签、自动填充、约束和外部表单的同一输入节点", async () => {
  const ref = createRef<HTMLInputElement>();
  const submit = vi.fn();
  const { host } = await renderUi(
    <>
      <form
        id="login"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="current">当前密码</label>
        <button type="submit">登录</button>
      </form>
      <PasswordInput
        ref={ref}
        id="current"
        form="login"
        name="secret"
        required
        autoComplete="current-password"
        defaultValue="initial"
      />
    </>,
  );
  const input = ref.current!;
  expect(input.type).toBe("password");
  expect(input.labels?.[0]?.textContent).toBe("当前密码");
  expect(input.required).toBe(true);
  expect(host.querySelector('[aria-label="生成随机密码"]')).toBeNull();
  const toggle = host.querySelector<HTMLButtonElement>('[aria-label="显示密码"]')!;
  await act(() => toggle.click());
  expect(ref.current).toBe(input);
  expect(input.type).toBe("text");
  expect(input.autocomplete).toBe("current-password");
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(new FormData(input.form!).get("secret")).toBe("initial");
  await act(() => toggle.click());
  expect(input.type).toBe("password");
  expect(submit).not.toHaveBeenCalled();
});

test("随机密码写入受控字段并触发一次 change，辅助按钮不提交表单", async () => {
  const random = vi.spyOn(crypto, "getRandomValues");
  const change = vi.fn();
  const submit = vi.fn();
  function Form() {
    const [value, setValue] = useState("");
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <PasswordInput
          name="secret"
          autoComplete="new-password"
          value={value}
          onChange={(event) => {
            change(event.currentTarget.value);
            setValue(event.currentTarget.value);
          }}
        />
        <button type="submit">保存</button>
      </form>
    );
  }
  const { host } = await renderUi(<Form />);
  const input = host.querySelector("input")!;
  const generate = host.querySelector<HTMLButtonElement>('[aria-label="生成随机密码"]')!;
  await act(() => generate.click());
  expect(random).toHaveBeenCalledWith(expect.any(Uint8Array));
  expect(input.value).toMatch(/^[A-Za-z0-9_-]{24}$/);
  expect(input.type).toBe("password");
  expect(input.autocomplete).toBe("new-password");
  expect(change).toHaveBeenCalledExactlyOnceWith(input.value);
  expect(submit).not.toHaveBeenCalled();
  await act(() => input.form!.requestSubmit());
  expect(submit).toHaveBeenCalledOnce();
  expect(new FormData(input.form!).get("secret")).toBe(input.value);
});

test("IME 确认不会触发回车快捷键，普通 Enter 保留浏览器默认提交", async () => {
  const key = vi.fn();
  const parent = vi.fn();
  const start = vi.fn();
  const end = vi.fn();
  const { host } = await renderUi(
    <form onKeyDown={parent}>
      <PasswordInput onKeyDown={key} onCompositionStart={start} onCompositionEnd={end} />
      <button type="submit">提交</button>
    </form>,
  );
  const input = host.querySelector("input")!;
  const enter = (options: KeyboardEventInit) =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...options }));
  input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  expect(enter({})).toBe(false);
  input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  expect(enter({ isComposing: true })).toBe(false);
  expect(enter({ keyCode: 229 })).toBe(false);
  expect(start).toHaveBeenCalledOnce();
  expect(end).toHaveBeenCalledOnce();
  expect(key).not.toHaveBeenCalled();
  expect(parent).not.toHaveBeenCalled();
  expect(enter({})).toBe(true);
  expect(key).toHaveBeenCalledOnce();
  expect(parent).toHaveBeenCalledOnce();
});

test("非受控密码可重置，只读和禁用状态禁止生成", async () => {
  const field = (props: { readOnly?: boolean; disabled?: boolean } = {}) => (
    <form>
      <PasswordInput name="pw" defaultValue="before" minLength={32} {...props} />
    </form>
  );
  const { host, render } = await renderUi(field());
  const input = host.querySelector("input")!;
  const generate = host.querySelector<HTMLButtonElement>('[aria-label="生成随机密码"]')!;
  await act(() => generate.click());
  expect(input.value).toHaveLength(32);
  input.form!.reset();
  expect(input.value).toBe("before");
  await render(field({ readOnly: true }));
  expect(generate.disabled).toBe(true);
  await render(field({ disabled: true }));
  expect([...host.querySelectorAll("button")].every((button) => button.disabled)).toBe(true);
});
