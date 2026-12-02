import type { TaskFolderTree, TaskFolderWriteResult } from "@huhu/contracts";
import { Banner, Button, Field, FormDialog, Select } from "@huhu/ui";
import { createRequestId, useEngine } from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";
import { DEFAULT_FOLDER_COLOR, FOLDER_COLORS, FOLDER_ICONS } from "../shared/folder-look.js";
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

export function TaskFolderEditor({ edit, open, tree, onClose, onClosed, onSaved }: { edit: FolderEdit; open: boolean; tree: TaskFolderTree; onClose(): void; onClosed(): void; onSaved(id: string): void }) {
  const engine = useEngine();
  const treeVersion = useRef(tree.treeVersion).current;
  const folder = edit.mode === "create" ? undefined : edit.folder;
  const [parentId, setParent] = useState<string | null>(edit.mode === "create" ? edit.parentId : edit.folder.parentId);
  const [color, setColor] = useState(folder?.color?.startsWith("#") ? "custom" : (folder?.color ?? ""));
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [error, setError] = useState("");
  const intent = useRef<{ input: string; key: string } | null>(null);
  const nameId = useId();
  const parentLabelId = useId();
  const orderId = useId();
  const colorId = useId();
  const customColorId = useId();
  const iconId = useId();
  const blocked = edit.mode === "move" ? folderScope(tree.folders, edit.folder.id, true) : undefined;
  const parents = tree.folders.filter(({ id }) => !blocked?.has(id));
  const duplicate = (name: string) => tree.folders.some((entry) => entry.id !== folder?.id && entry.parentId === parentId && entry.name === name.trim());
  const peers = tree.folders.filter((entry) => entry.id !== folder?.id && entry.parentId === parentId);
  const title = edit.mode === "create" ? "新建分类" : edit.mode === "edit" ? "编辑分类" : "移动分类";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!open || writing.current) return;
    const data = new FormData(event.currentTarget);
    const details = { name: String(data.get("name") ?? ""), color: color === "custom" ? String(data.get("customColor") ?? "") : color || null, icon: String(data.get("icon") ?? "") || null };
    if (duplicate(edit.mode === "move" ? edit.folder.name : details.name)) {
      setError("目标分类已有同名子分类。");
      return;
    }
    const placement = { beforeId: String(data.get("before") ?? "") || null };
    const preconditions = folder ? { id: folder.id, expectedVersion: folder.version, expectedTreeVersion: treeVersion } : { expectedTreeVersion: treeVersion };
    const input = edit.mode === "create" ? { ...preconditions, parentId, ...details, placement } : edit.mode === "edit" ? { ...preconditions, patch: details } : { ...preconditions, parentId, placement };
    const encoded = JSON.stringify(input);
    if (intent.current?.input !== encoded) intent.current = { input: encoded, key: createRequestId() };
    writing.current = true;
    setError("");
    setBusy(true);
    try {
      const result = await engine.call<TaskFolderWriteResult>(edit.mode === "edit" ? "tasks.folders.update" : `tasks.folders.${edit.mode}`, input, { write: true, intentKey: intent.current.key });
      onSaved(result.folder.id);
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
      title={title}
      busy={busy}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      actions={(form) => (
        <>
          <Button onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button type="submit" form={form} variant="primary" loading={busy}>
            保存分类
          </Button>
        </>
      )}
      main={
        <>
          {error ? <Banner tone="danger">{error}</Banner> : null}
          {edit.mode !== "move" ? (
            <>
              <Field label="分类名称" htmlFor={nameId}>
                <input id={nameId} name="name" defaultValue={folder?.name} required autoFocus />
              </Field>
              <Field label="颜色" htmlFor={colorId}>
                <Select id={colorId} value={color} onChange={(event) => setColor(event.currentTarget.value)}>
                  <option value="">默认</option>
                  {FOLDER_COLORS.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                  <option value="custom">自定义</option>
                </Select>
              </Field>
              {color === "custom" ? (
                <Field label="自定义颜色" htmlFor={customColorId}>
                  <input id={customColorId} name="customColor" defaultValue={folder?.color?.startsWith("#") ? folder.color : DEFAULT_FOLDER_COLOR} required />
                </Field>
              ) : null}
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
            </>
          ) : null}
          {edit.mode !== "edit" ? (
            <>
              <Field label="父级分类" htmlFor={parentLabelId}>
                <Select id={parentLabelId} value={parentId ?? ""} onChange={(event) => setParent(event.currentTarget.value || null)}>
                  <FolderOptions folders={parents} />
                </Select>
              </Field>
              {peers.length ? (
                <Field label="排序位置" htmlFor={orderId}>
                  <Select key={parentId} id={orderId} name="before" defaultValue="">
                    <option value="">末尾</option>
                    {peers.map(({ id, name }) => (
                      <option key={id} value={id}>
                        在{name}之前
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
            </>
          ) : null}
        </>
      }
    />
  );
}
