import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Toaster, toast as sonnerToast, type ExternalToast } from "sonner";
import { Check, CheckCircle2, AlertCircle, Copy, Info, LoaderCircle, X } from "lucide-react";
import { Button, IconButton } from "./ui.js";
import { useTextCopy, type ClipboardWriter } from "./clipboard.js";

export type FeedbackKind = "success" | "error" | "info" | "warning";

/** Copy a value with a manual fallback, or report the outcome of a caller-owned write. */
export function CopyFeedbackButton({
  label,
  onCopy,
  value,
  writeText,
  text,
  disabled,
  successMessage,
  errorMessage = "复制失败，可重试",
  className = "",
}: {
  label: string;
  text?: string;
  disabled?: boolean;
  successMessage?: string;
  errorMessage?: string | ((cause: unknown) => string);
  className?: string;
} & ({ value: string | (() => string); writeText?: ClipboardWriter | undefined; onCopy?: never } | { value?: never; writeText?: never; onCopy(): void | boolean | Promise<void | boolean> })) {
  const [status, setStatus] = useState<"idle" | "pending" | "success" | "error">("idle");
  const [failure, setFailure] = useState("");
  const operation = useRef<symbol | null>(null);
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = status === "pending";
  const clipboard = useTextCopy(writeText);

  useLayoutEffect(
    () => () => {
      operation.current = null;
      clearTimeout(reset.current);
    },
    [],
  );

  async function copy() {
    if (disabled || operation.current) return;
    const current = Symbol();
    operation.current = current;
    clearTimeout(reset.current);
    setStatus("pending");
    let succeeded: boolean;
    let cause: unknown;
    try {
      succeeded = value === undefined ? (await onCopy()) !== false : (await clipboard.copy(typeof value === "function" ? value() : value)) === "copied";
    } catch (error) {
      succeeded = false;
      cause = error;
    }
    if (operation.current !== current) return;
    operation.current = null;
    if (!succeeded) setFailure(typeof errorMessage === "function" ? errorMessage(cause) : errorMessage);
    setStatus(succeeded ? "success" : "error");
    if (succeeded) reset.current = setTimeout(() => setStatus("idle"), 1000);
  }

  const button = {
    icon: status === "success" ? Check : Copy,
    disabled,
    "aria-busy": pending || undefined,
    "aria-disabled": pending || undefined,
    title: status === "success" ? (successMessage ?? "已复制") : label,
    onClick: () => void copy(),
  };
  const showStatus = status === "error" || (status === "success" && successMessage !== undefined);
  return (
    <div className={`hu-copy-feedback ${className}`.trimEnd()} data-status={status} data-local-feedback={text !== undefined || successMessage !== undefined || undefined}>
      {text === undefined ? (
        <IconButton {...button} controlSize="micro" label={label} />
      ) : (
        <Button {...button} variant="ghost" controlSize="compact" aria-label={label}>
          <span>{text}</span>
        </Button>
      )}
      <span role="status" className="hu-copy-feedback-status" data-visible={showStatus || undefined}>
        {status === "error" ? failure : status === "success" ? (successMessage ?? "已复制") : pending ? "正在复制…" : ""}
      </span>
      {clipboard.dialog}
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
