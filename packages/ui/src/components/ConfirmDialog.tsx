import { useRef, type ReactNode } from "react";
import { Dialog, type DialogProps } from "./Dialog.js";
import { Button } from "./ui.js";

export interface ConfirmDialogProps extends Pick<
  DialogProps,
  "open" | "title" | "description" | "returnFocusRef" | "resolveReturnFocus" | "onClosed" | "error" | "testId"
> {
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm(): void;
  onCancel(): void;
}

export function ConfirmDialog({
  confirmLabel = "确认",
  cancelLabel = "取消",
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
  children,
  ...dialog
}: ConfirmDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      {...dialog}
      layout="confirmation"
      dismissOnBackdrop="click"
      initialFocusRef={cancel}
      busy={loading}
      onClose={onCancel}
      actions={
        <>
          <Button ref={cancel} disabled={loading} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
