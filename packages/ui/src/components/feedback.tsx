import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Toaster, toast as sonnerToast, type ExternalToast } from "sonner";
import { Check, CheckCircle2, AlertCircle, Copy, Info, LoaderCircle, X } from "lucide-react";
import { IconButton } from "./ui.js";

export type FeedbackKind = "success" | "error" | "info" | "warning";

/** The caller owns the clipboard write. Resolve after the write, return false or reject on failure. */
export function CopyFeedbackButton({ label, onCopy, errorMessage = "复制失败，可重试", className = "" }: { label: string; onCopy(): void | boolean | Promise<void | boolean>; errorMessage?: string; className?: string }) {
  const [status, setStatus] = useState<"idle" | "pending" | "success" | "error">("idle");
  const operation = useRef<symbol | null>(null);
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = status === "pending";

  useLayoutEffect(
    () => () => {
      operation.current = null;
      clearTimeout(reset.current);
    },
    [],
  );

  async function copy() {
    if (operation.current) return;
    const current = Symbol();
    operation.current = current;
    clearTimeout(reset.current);
    setStatus("pending");
    let succeeded: boolean;
    try {
      succeeded = (await onCopy()) !== false;
    } catch {
      succeeded = false;
    }
    if (operation.current !== current) return;
    operation.current = null;
    setStatus(succeeded ? "success" : "error");
    if (succeeded) reset.current = setTimeout(() => setStatus("idle"), 1000);
  }

  return (
    <div className={`hu-copy-feedback ${className}`.trimEnd()} data-status={status}>
      <IconButton
        label={label}
        icon={status === "success" ? Check : Copy}
        controlSize="micro"
        aria-busy={pending || undefined}
        aria-disabled={pending || undefined}
        title={status === "success" ? "已复制" : label}
        onClick={() => void copy()}
      />
      <span role="status" className="hu-copy-feedback-status">
        {status === "error" ? errorMessage : status === "success" ? "已复制" : pending ? "正在复制…" : ""}
      </span>
    </div>
  );
}

/** Feedback owned by the target toaster, for operations that outlive the calling pane. */
export function showWorkbenchFeedback(scope: string, message: string, kind: FeedbackKind = "success", options: ExternalToast = {}) {
  const method = ["success", "error", "warning", "info"].includes(kind) ? kind : "info";
  return sonnerToast[method](message, { duration: kind === "error" ? 7000 : 3500, ...options, toasterId: scope });
}

export function useWorkbenchFeedback(scope: string) {
  const owned = useRef(new Set<string | number>());
  useEffect(
    () => () => {
      for (const id of owned.current) sonnerToast.dismiss(id);
      owned.current.clear();
    },
    [scope],
  );
  return useCallback(
    (message: string, kind: FeedbackKind = "success", options: ExternalToast = {}) => {
      const id = showWorkbenchFeedback(scope, message, kind, {
        ...options,
        onDismiss: (item) => {
          owned.current.delete(item.id);
          options.onDismiss?.(item);
        },
        onAutoClose: (item) => {
          owned.current.delete(item.id);
          options.onAutoClose?.(item);
        },
      });
      owned.current.add(id);
      return id;
    },
    [scope],
  );
}

export function WorkbenchToaster({ scope, mode = "light" }: { scope: string; mode?: "light" | "dark" }) {
  return (
    <Toaster
      id={scope}
      theme={mode}
      position="bottom-right"
      duration={3500}
      visibleToasts={3}
      gap={8}
      offset={{ right: 20, bottom: 44 }}
      mobileOffset={{ right: 12, bottom: 40, left: 12 }}
      closeButton
      expand={false}
      containerAriaLabel="操作反馈"
      hotkey={["F8"]}
      icons={{
        success: <CheckCircle2 size={17} />,
        error: <AlertCircle size={17} />,
        warning: <AlertCircle size={17} />,
        info: <Info size={17} />,
        loading: <LoaderCircle size={17} className="hu-spin-alt" />,
        close: <X size={13} />,
      }}
      toastOptions={{
        closeButtonAriaLabel: "关闭消息",
        classNames: {
          toast: "huhu-toast toast",
          title: "huhu-toast-title",
          description: "huhu-toast-description",
          success: "success",
          error: "error",
          warning: "warning",
          info: "info",
        },
      }}
    />
  );
}
