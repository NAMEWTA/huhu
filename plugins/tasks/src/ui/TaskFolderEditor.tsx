import { TaskFolderNameSchema, type TaskFolderTree, type TaskFolderWriteResult } from "@huhu/contracts";
import { Banner, Button, Field, FormDialog, Select } from "@huhu/ui";
import { createRequestId, useEngine } from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";
import { FOLDER_ICONS } from "../shared/folder-look.js";
import { folderScope } from "../shared/folders.js";

type Folder = TaskFolderTree["folders"][number];
export type FolderEdit = { mode: "create"; parentId: string | null } | { mode: "edit" | "move"; folder: Folder };

export function FolderOptions({ folders }: { folders: readonly Folder[] }) {
  return (
    <>
      <option value="">根目录</option>
      {folders.map(({ id, path }) => (
        <option key={id} value={id}>
          {path.join(" / ")}
        </option>
      ))}
    </>
  );
}

export function TaskFolderEditor({
  edit,
  open,
  tree,
  onClose,
  onClosed,
  onSaved,
  resolveReturnFocus,
}: {
  edit: FolderEdit;
  open: boolean;
  tree: TaskFolderTree;
  onClose(): void;
  onClosed(): void;
  onSaved(folder: TaskFolderWriteResult["folder"]): void;
  resolveReturnFocus?: (() => HTMLElement | null) | undefined;
}) {
  const engine = useEngine();
  const treeVersion = useRef(tree.treeVersion).current;
  const folder = edit.mode === "create" ? undefined : edit.folder;
  const [parentId, setParent] = useState<string | null>(edit.mode === "create" ? edit.parentId : edit.folder.parentId);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [error, setError] = useState("");
  const intent = useRef<{ input: string; key: string } | null>(null);
  const nameId = useId();
  const parentLabelId = useId();
  const iconId = useId();
  const blocked = edit.mode === "move" ? folderScope(tree.folders, edit.folder.id, true) : undefined;
  const parents = tree.folders.filter(({ id }) => !blocked?.has(id));
  const duplicate = (name: string) =>
    tree.folders.some((entry) => entry.id !== folder?.id && entry.parentId === parentId && entry.name === name.trim());
  const sameParent = edit.mode === "move" && parentId === edit.folder.parentId;
  const parentPath =
    parentId === null ? "根目录" : (tree.folders.find(({ id }) => id === parentId)?.path.join(" / ") ?? "分类不可用");
  const title = edit.mode === "create" ? "新建分类" : edit.mode === "edit" ? "编辑分类" : "移动分类";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!open || writing.current || sameParent) return;
    const data = new FormData(event.currentTarget);
    const name = edit.mode === "move" ? edit.folder.name : String(data.get("name") ?? "");
    const validated = TaskFolderNameSchema.safeParse(name);
    if (!validated.success) {
      setError(validated.error.issues[0]!.message);
      return;
    }
    if (duplicate(validated.data)) {
      setError("目标分类已有同名子分类。");
      return;
    }
    const preconditions = folder
      ? { id: folder.id, expectedVersion: folder.version, expectedTreeVersion: treeVersion }
      : { expectedTreeVersion: treeVersion };
    const input =
      edit.mode === "create"
        ? { ...preconditions, parentId, name: validated.data }
        : edit.mode === "edit"
          ? { ...preconditions, patch: { name: validated.data, icon: String(data.get("icon") ?? "") || null } }
          : { ...preconditions, parentId };
    const encoded = JSON.stringify(input);
    if (intent.current?.input !== encoded) intent.current = { input: encoded, key: createRequestId() };
    writing.current = true;
    setError("");
    setBusy(true);
    try {
      const result = await engine.call<TaskFolderWriteResult>(
        edit.mode === "edit" ? "tasks.folders.update" : `tasks.folders.${edit.mode}`,
        input,
        { write: true, intentKey: intent.current.key },
      );
      onSaved(result.folder);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <FormDialog
      open={open}
      onClosed={onClosed}
      resolveReturnFocus={resolveReturnFocus}
      title={title}
      busy={busy}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      actions={(form) => (
        <>
          <Button onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button type="submit" form={form} variant="primary" disabled={sameParent} loading={busy}>
            {edit.mode === "create" ? "创建分类" : "保存分类"}
          </Button>
        </>
      )}
      main={
        <>
          {error ? <Banner tone="danger">{error}</Banner> : null}
          {edit.mode === "create" ? <p className="tasks-hint">父分类 · {parentPath}</p> : null}
          {edit.mode !== "move" ? (
            <Field label="分类名称" htmlFor={nameId}>
              <input id={nameId} name="name" defaultValue={folder?.name} required autoFocus />
            </Field>
          ) : null}
          {edit.mode === "edit" ? (
            <Field label="图标" htmlFor={iconId}>
              <Select id={iconId} name="icon" defaultValue={folder?.icon ?? ""}>
                <option value="">默认</option>
                {FOLDER_ICONS.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {edit.mode === "move" ? (
            <Field label="父级分类" htmlFor={parentLabelId}>
              <Select
                id={parentLabelId}
                value={parentId ?? ""}
                autoFocus={edit.mode === "move"}
                onChange={(event) => setParent(event.currentTarget.value || null)}
              >
                <FolderOptions folders={parents} />
              </Select>
            </Field>
          ) : null}
        </>
      }
    />
  );
}
