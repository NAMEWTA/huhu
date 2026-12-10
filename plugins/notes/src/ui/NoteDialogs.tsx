import { Button, Dialog, Field, Select } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { FileText } from "lucide-react";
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
  folders,
  error,
  onClose,
  onCreate,
}: {
  open: boolean;
  folder: string;
  folders: string[];
  error: string | null;
  onClose(): void;
  onCreate(v: { name: string; folder: string; template: string }): Promise<void>;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [dir, setDir] = useState(folder);
  const [template, setTemplate] = useState("blank");
  const templates = useCapability<string[]>("notes.templates.list");
  return (
    <Dialog
      open={open}
      title={n.newTitle}
      description={n.newDesc}
      error={error}
      onClose={onClose}
      testId="new-note-dialog"
      actions={
        <>
          <Button onClick={onClose}>{n.cancel}</Button>
          <Button variant="primary" icon={FileText} disabled={!name.trim()} onClick={() => void onCreate({ name: name.trim(), folder: dir, template })} data-testid="new-note-submit">
            {n.create}
          </Button>
        </>
      }
    >
      <form
        className="hu-form-body"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void onCreate({ name: name.trim(), folder: dir, template });
        }}
      >
        <Field label={n.fileName} htmlFor={id + "-name"} description={n.fileNameHint}>
          <input id={id + "-name"} autoFocus placeholder={n.fileNameHint} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={n.folderLabel} htmlFor={id + "-folder"}>
          <Select id={id + "-folder"} value={dir} onChange={(e) => setDir(e.target.value)}>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f || n.folderHint}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={n.template} htmlFor={id + "-template"}>
          <Select id={id + "-template"} value={template} onChange={(e) => setTemplate(e.target.value)}>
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
      </form>
    </Dialog>
  );
}

export function MoveDialog({ open, note, folders, error, onClose, onMove }: { open: boolean; note: NoteRef; folders: string[]; error: string | null; onClose(): void; onMove(dir: string): Promise<void> }) {
  const id = useId();
  const current = note.path.includes("/") ? note.path.slice(0, note.path.lastIndexOf("/")) : "";
  const [dir, setDir] = useState(current);
  return (
    <Dialog
      open={open}
      title={n.moveTitle}
      description={`把「${note.title}」移到另一个文件夹；指向它的双链会同步更新。`}
      error={error}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{n.cancel}</Button>
          <Button variant="primary" disabled={dir === current} onClick={() => void onMove(dir)}>
            {n.moveDo}
          </Button>
        </>
      }
    >
      <Field label={n.folderLabel} htmlFor={id + "-folder"}>
        <Select id={id + "-folder"} value={dir} onChange={(e) => setDir(e.target.value)}>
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
