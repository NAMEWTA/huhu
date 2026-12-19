import { Button, Dialog, Field, Select } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { FileText, Folder } from "lucide-react";
import { useId, useState } from "react";
import { n } from "./i18n.js";
import type { NoteRef } from "./NoteExplorer.js";

// 从 NotesModule 拆出的叶子组件（对话框 / 批注输入）；NotesModule 只做组合（S1 任务 1.5）。

export function NameDialog({
  open,
  title,
  description,
  label,
  initial = "",
  submit,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description?: string;
  label: string;
  initial?: string;
  submit: string;
  error: string | null;
  onClose(): void;
  onSubmit(name: string): Promise<void>;
}) {
  const id = useId();
  const [name, setName] = useState(initial);
  return (
    <Dialog
      open={open}
      title={title}
      {...(description ? { description } : {})}
      error={error}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{n.cancel}</Button>
          <Button variant="primary" disabled={!name.trim()} onClick={() => void onSubmit(name.trim())} data-testid="name-dialog-submit">
            {submit}
          </Button>
        </>
      }
    >
      <form
        className="hu-form-body"
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.repeat)) event.preventDefault();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void onSubmit(name.trim());
        }}
      >
        <Field label={label} htmlFor={id}>
          <input id={id} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </form>
    </Dialog>
  );
}

export function NewNoteDialog({
  open,
  folder,
  quick,
  folders,
  disabled,
  error,
  onClose,
  onCreate,
}: {
  open: boolean;
  folder: string;
  quick: boolean;
  folders: string[];
  disabled: boolean;
  error: string | null;
  onClose(): void;
  onCreate(v: { name: string; folder: string; template: string; body: string }): Promise<void>;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [dir, setDir] = useState(folder);
  const [template, setTemplate] = useState("blank");
  const [body, setBody] = useState("");
  const baseName = name.trim().replace(/\.md$/i, "").trim();
  const templates = useCapability<string[]>("notes.templates.list");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!baseName || busy || disabled) return;
    setBusy(true);
    try {
      await onCreate({ name: name.trim(), folder: dir, template, body });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      title={quick ? n.newNote : n.newTitle}
      compact
      error={error}
      onClose={onClose}
      busy={busy}
      testId="new-note-dialog"
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            {n.cancel}
          </Button>
          <Button variant="primary" type="submit" form={id} icon={FileText} loading={busy} disabled={disabled || !baseName} data-testid="new-note-submit">
            {n.create}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="notes-create-form"
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || event.repeat)) event.preventDefault();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label={n.fileName} htmlFor={id + "-name"}>
          <input id={id + "-name"} name="name" required readOnly={busy} autoFocus placeholder="笔记标题" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="notes-create-options">
          <Field label={n.template} htmlFor={id + "-template"}>
            <Select disabled={busy} name="template" id={id + "-template"} value={template} onChange={(e) => setTemplate(e.target.value)}>
              {(Object.keys(n.templates) as (keyof typeof n.templates)[]).map((k) => (
                <option key={k} value={k}>
                  {n.templates[k]}
                </option>
              ))}
              {templates.data?.map((path) => (
                <option key={path} value={path}>
                  {path}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={n.folderLabel} htmlFor={id + "-folder"}>
            <Select disabled={busy} name="folder" id={id + "-folder"} value={dir} onChange={(e) => setDir(e.target.value)}>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f || n.folderHint}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="正文" htmlFor={id + "-body"}>
          <textarea id={id + "-body"} name="body" readOnly={busy} rows={4} value={body} placeholder={template === "blank" ? "开始写作，或稍后在编辑器中填写" : "在模板后追加内容（可选）"} onChange={(event) => setBody(event.target.value)} />
        </Field>
        <div className="notes-create-path">
          <Folder size={14} aria-hidden />
          <span>
            {dir || n.folderHint} / <strong>{baseName || "未命名"}.md</strong>
          </span>
        </div>
      </form>
    </Dialog>
  );
}

export function MoveDialog({ open, note, folders, error, onClose, onMove }: { open: boolean; note: NoteRef; folders: string[]; error: string | null; onClose(): void; onMove(dir: string): Promise<void> }) {
  const id = useId();
  const current = note.path.includes("/") ? note.path.slice(0, note.path.lastIndexOf("/")) : "";
  const [dir, setDir] = useState(current);
  const [busy, setBusy] = useState(false);
  async function move() {
    if (busy || dir === current) return;
    setBusy(true);
    try {
      await onMove(dir);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      busy={busy}
      title={n.moveTitle}
      description={`把「${note.title}」移到另一个文件夹；指向它的双链会同步更新。`}
      error={error}
      onClose={onClose}
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            {n.cancel}
          </Button>
          <Button variant="primary" loading={busy} disabled={dir === current} onClick={() => void move()}>
            {n.moveDo}
          </Button>
        </>
      }
    >
      <Field label={n.folderLabel} htmlFor={id + "-folder"}>
        <Select disabled={busy} id={id + "-folder"} value={dir} onChange={(e) => setDir(e.target.value)}>
          {folders.map((f) => (
            <option key={f} value={f}>
              {f || "资料库根目录"}
            </option>
          ))}
        </Select>
      </Field>
    </Dialog>
  );
}
