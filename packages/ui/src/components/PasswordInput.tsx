import { Dices } from "lucide-react";
import { useImperativeHandle, useRef, useState, type ComponentPropsWithRef } from "react";
import { IconButton, SecretVisibilityButton } from "./ui.js";

export interface PasswordInputProps extends Omit<ComponentPropsWithRef<"input">, "type" | "children"> {
  /** 新密码默认提供生成按钮。确认密码等需要手动录入的场景可关闭。生成至少需要 22 个字符（132 位）。 */
  generate?: boolean;
}

// 64 symbols give six unbiased bits per byte. Never substitute a non-cryptographic source.
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function PasswordInput({
  ref,
  autoComplete = "new-password",
  generate = autoComplete === "new-password",
  onCompositionStart,
  onCompositionEnd,
  onKeyDown,
  ...props
}: PasswordInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const [visible, setVisible] = useState(false);
  useImperativeHandle(ref, () => input.current!, []);

  const minimum = Math.max(22, props.minLength ?? 0);
  const length = Math.min(props.maxLength ?? Infinity, Math.max(24, minimum));
  function fill() {
    const field = input.current;
    if (!field || field.disabled || field.readOnly || composing.current) return;
    const random = crypto.getRandomValues(new Uint8Array(length));
    // Replace through the native editing API so React's onChange and the form observe the same value.
    field.setRangeText(Array.from(random, (byte) => alphabet[byte & 63]).join(""), 0, field.value.length, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  return (
    <span className="hu-password-input">
      <input
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        {...props}
        ref={input}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        onCompositionStart={(event) => {
          composing.current = true;
          onCompositionStart?.(event);
        }}
        onCompositionEnd={(event) => {
          composing.current = false;
          onCompositionEnd?.(event);
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
          ) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          onKeyDown?.(event);
        }}
      />
      <SecretVisibilityButton visible={visible} subject="密码" disabled={!!props.disabled} onChange={setVisible} />
      {generate && length >= minimum && length <= 65_536 && (
        <IconButton icon={Dices} label="生成随机密码" disabled={props.disabled || props.readOnly} onClick={fill} />
      )}
    </span>
  );
}
