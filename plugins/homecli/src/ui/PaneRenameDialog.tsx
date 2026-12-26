import { Button, EntryInput, Field, FormDialog, type DialogPresentation } from "@huhu/ui";
import { useRef, useState } from "react";

export type PaneRename = {
  name: string;
  allowed: boolean;
  failure?: string | undefined;
  onName(value: string): void;
  onSave(name: string): Promise<boolean>;
  onClose(): void;
};

export function PaneRenameDialog({ presentation, edit }: { presentation: DialogPresentation; edit: PaneRename }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);
  const name = edit.name.trim();
  async function save() {
    if (!presentation.open || pending.current || !name || !edit.allowed) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if (await edit.onSave(name)) edit.onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <FormDialog
      {...presentation}
      title="重命名分栏"
      busy={busy}
      error={error ?? edit.failure ?? (!edit.allowed && !busy ? "当前分栏不可编辑，请重新核对连接和控制权。" : null)}
      onClose={edit.onClose}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      main={
        <Field label="分栏名称">
          <EntryInput
            aria-label="分栏名称"
            value={edit.name}
            disabled={busy}
            onChange={(event) => edit.onName(event.currentTarget.value)}
          />
        </Field>
      }
      actions={(form) => (
        <>
          <Button disabled={busy} onClick={edit.onClose}>
            取消
          </Button>
          <Button variant="primary" type="submit" form={form} disabled={!name || !edit.allowed} loading={busy}>
            保存
          </Button>
        </>
      )}
    />
  );
}
