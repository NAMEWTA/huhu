import React, { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Toaster, toast as sonnerToast, type ExternalToast } from "sonner";
import { Check, CheckCircle2, AlertCircle, Copy, Info, LoaderCircle, X, type LucideProps } from "lucide-react";
import { Button, IconButton, type IconButtonProps } from "./ui.js";
import { useTextCopy, type ClipboardWriter } from "./clipboard.js";
import { APPEARANCE_CHANGED, appearanceController, resolveMode } from "../theme.js";

export type FeedbackKind = "success" | "error" | "info" | "warning";

const CopyFeedbackIcon = forwardRef<SVGSVGElement, LucideProps>(function CopyFeedbackIcon(props, ref) {
  return (
    <svg {...props} ref={ref} viewBox="0 0 24 24">
      <Copy className="hu-copy-idle" />
      <Check className="hu-copy-done" />
      <LoaderCircle className="hu-copy-pending hu-spin" />
    </svg>
  );
});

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
  rowAction,
}: {
  label: string;
  text?: string;
  disabled?: boolean;
  successMessage?: string;
  errorMessage?: string | ((cause: unknown) => string);
  className?: string;
  rowAction?: IconButtonProps["rowAction"];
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
    icon: CopyFeedbackIcon,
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
        <IconButton {...button} {...(rowAction && { rowAction })} controlSize="micro" label={label} />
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

/** Workbench feedback for operations that outlive the calling pane. */
export function showWorkbenchFeedback(message: string, kind: FeedbackKind = "success", options: Omit<ExternalToast, "toasterId"> = {}) {
  const method = ["success", "error", "warning", "info"].includes(kind) ? kind : "info";
  return sonnerToast[method](message, { duration: kind === "error" ? 7000 : options.action ? 5000 : 3500, ...options });
}

export function dismissWorkbenchFeedback(id: string | number) {
  sonnerToast.dismiss(id);
}

export function useWorkbenchFeedback(scope?: string) {
  const owned = useRef(new Set<string | number>());
  useEffect(
    () => () => {
      for (const id of owned.current) sonnerToast.dismiss(id);
      owned.current.clear();
    },
    [scope],
  );
  return useCallback((message: string, kind: FeedbackKind = "success", options: Omit<ExternalToast, "toasterId"> = {}) => {
    const id = showWorkbenchFeedback(message, kind, {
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
  }, []);
}

function subscribeToAppearance(update: () => void) {
  window.addEventListener(APPEARANCE_CHANGED, update);
  return () => window.removeEventListener(APPEARANCE_CHANGED, update);
}

function resolvedToastMode() {
  return resolveMode(appearanceController().get().mode, window.matchMedia?.("(prefers-color-scheme: dark)")?.matches === true);
}

export function WorkbenchToaster({ scope }: { scope?: string } = {}) {
  const mode = useSyncExternalStore(subscribeToAppearance, resolvedToastMode, () => "light" as const);
  return (
    <Toaster
      {...(scope && { id: scope })}
      theme={mode}
      position="bottom-right"
      duration={3500}
      visibleToasts={3}
      gap={8}
      offset={{ right: "max(20px, env(safe-area-inset-right, 0px))", bottom: "calc(44px + env(safe-area-inset-bottom, 0px))" }}
      mobileOffset={{ right: "max(12px, env(safe-area-inset-right, 0px))", bottom: "calc(40px + env(safe-area-inset-bottom, 0px))", left: "max(12px, env(safe-area-inset-left, 0px))" }}
      closeButton
      expand={false}
      containerAriaLabel="操作反馈"
      hotkey={["F8"]}
      icons={{
        success: <CheckCircle2 size={17} />,
        error: <AlertCircle size={17} />,
        warning: <AlertCircle size={17} />,
        info: <Info size={17} />,
        loading: <LoaderCircle size={17} className="hu-spin" />,
        close: <X size={13} />,
      }}
      toastOptions={{
        closeButtonAriaLabel: "关闭消息",
        classNames: {
          toast: "huhu-toast",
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
