import { type DialogPresentation, Dialog } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { useState } from "react";
import {
  backupModuleLabels,
  backupModules,
  missingBackupModules,
  type BackupModule,
  type ExportedBackup,
} from "../shared/backups.js";
import type { Book } from "../shared/books.js";
import { downloadFile, useLedgerAction } from "./primitives.js";
export function ModuleFields({
  available,
  selected,
  onChange,
  disabled,
}: {
  available: readonly BackupModule[];
  selected: BackupModule[];
  onChange(next: BackupModule[]): void;
  disabled?: boolean;
}) {
  const required = new Set(
    selected.filter((module) => missingBackupModules(selected.filter((entry) => entry !== module)).includes(module)),
  );
  function change(module: BackupModule, checked: boolean) {
    if (!checked) {
      if (!required.has(module)) onChange(selected.filter((value) => value !== module));
      return;
    }
    const next = [...selected, module];
    onChange([...next, ...missingBackupModules(next).filter((entry) => available.includes(entry))]);
  }
  return (
    <fieldset className="hu-stack" disabled={disabled}>
      <legend>选择模块</legend>
      {available.map((module) => (
        <label key={module}>
          <input
            type="checkbox"
            checked={selected.includes(module)}
            disabled={required.has(module)}
            onChange={(event) => change(module, event.currentTarget.checked)}
          />{" "}
          {backupModuleLabels[module]}
        </label>
      ))}
    </fieldset>
  );
}

export function Dependencies({ modules }: { modules: readonly BackupModule[] }) {
  const missing = missingBackupModules(modules);
  return missing.length ? (
    <p role="status">请补选 {missing.map((module) => backupModuleLabels[module]).join("、")}。</p>
  ) : null;
}

export function ExportDialog({
  presentation,
  book,
  close,
}: { book: Book; close(): void } & { presentation?: DialogPresentation }) {
  const action = useLedgerAction();
  const [modules, setModules] = useState<BackupModule[]>([...backupModules]);
  async function save() {
    const archive = await action.run<ExportedBackup>("ledger.backups.export", { bookId: book.id, modules }, false);
    if (!archive) return;
    const bytes = Uint8Array.from(atob(archive.base64), (value) => value.charCodeAt(0));
    downloadFile(archive.fileName, new Blob([bytes], { type: "application/zip" }));
    close();
  }
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="导出账本包"
      description={"导出「" + book.name + "」 · " + book.defaultCurrency}
      busy={action.working}
      error={action.error}
      onClose={() => {
        if (!action.working) close();
      }}
      actions={
        <>
          <Button disabled={action.working} onClick={close}>
            取消
          </Button>
          <Button
            variant="primary"
            loading={action.working}
            disabled={modules.length === 0 || Boolean(missingBackupModules(modules).length)}
            onClick={() => void save()}
          >
            下载账本包
          </Button>
        </>
      }
    >
      <ModuleFields available={backupModules} selected={modules} onChange={setModules} disabled={action.working} />
      <Dependencies modules={modules} />
    </Dialog>
  );
}
