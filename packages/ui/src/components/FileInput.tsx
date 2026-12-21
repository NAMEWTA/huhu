import { FolderOpen } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type ComponentPropsWithRef } from "react";

type FileInputProps = Omit<ComponentPropsWithRef<"input">, "type" | "value" | "defaultValue" | "children">;

/** 原生输入覆盖整行，键盘、表单校验、文件拖放与选择对话框均由浏览器处理。 */
export function FileInput({ ref, onChange, ...props }: FileInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState("");
  useImperativeHandle(ref, () => input.current!, []);
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const clear = (event: Event) =>
      queueMicrotask(() => {
        if (!event.defaultPrevented && !input.current?.files?.length) setSelection("");
      });
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, [props.form]);

  return (
    <span className="hu-file-input">
      <input
        {...props}
        ref={input}
        type="file"
        title={props.title ?? (selection || "选择文件")}
        onChange={(event) => {
          const field = event.currentTarget;
          onChange?.(event);
          // 即时导入允许调用方同步清空，以便再次选中同一文件。
          const files = field.files;
          setSelection(files?.length ? (files.length === 1 ? files[0]!.name : `已选择 ${files.length} 个文件`) : "");
        }}
      />
      <span aria-hidden className="hu-file-trigger">
        <FolderOpen aria-hidden size={15} />
        选择文件
      </span>
      <span aria-hidden className="hu-file-name" data-empty={!selection || undefined}>
        {selection || "未选择文件"}
      </span>
    </span>
  );
}
