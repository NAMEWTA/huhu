import { Button, Dialog, Field, useWorkbenchFeedback } from "@huhu/ui";
import { useEffect, useRef, useState } from "react";
import { useEngine } from "../engine-client/react.js";

/** 全局快速捕获：`Mod+Shift+N` 在任意页面打开，Enter 保存到收件箱（来源由身份决定：桌面界面为 quick），Shift+Enter 换行。 */
export function QuickCapture({ onOpenCapture }: { onOpenCapture(id: string): void }) {
  const engine = useEngine();
  const feedback = useWorkbenchFeedback();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const writing = useRef(false);
  const saved = useRef(false);
  const clearSaved = () => {
    if (saved.current) setBody("");
    saved.current = false;
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.altKey) return;
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "n") {
        if (document.querySelector("dialog[open]:not([data-closing])")) return;
        e.preventDefault();
        clearSaved();
        setOpen(true);
        setError(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const close = () => {
    setOpen(false);
    setError(null);
  };
  const submit = async () => {
    const text = body.trim();
    if (!text || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError(null);
    try {
      const { id } = await engine.call<{ id: string }>("inbox.capture", { body: text }, { write: true });
      saved.current = true;
      close();
      feedback("已收集到收件箱", "success", { action: { label: "查看", onClick: () => onOpenCapture(id) } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      title="快速捕获"
      description="写下一个想法，稍后在收件箱里整理。"
      onClose={close}
      onClosed={clearSaved}
      busy={busy}
      testId="quick-capture"
      error={error}
      actions={
        <>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          <Button variant="primary" loading={busy} disabled={body.trim() === ""} data-testid="quick-capture-save" onClick={() => void submit()}>
            收集
          </Button>
        </>
      }
    >
      <Field label="想法">
        <textarea
          ref={area}
          aria-label="快速捕获内容"
          placeholder="写下想法或待办…"
          rows={4}
          value={body}
          readOnly={busy}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
              e.preventDefault();
              void submit();
            }
          }}
        />
      </Field>
    </Dialog>
  );
}
