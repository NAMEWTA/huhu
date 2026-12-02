import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { Button, Dialog, IconButton, Select } from "@huhu/ui";
import { createRequestId, useEngine } from "@huhu/workbench";
import { ArrowUp, Folder, SlidersHorizontal } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { FolderOptions } from "./TaskFolderEditor.js";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];

export const MAX_TITLE = 200;
/** 去首尾空格后须是 1–200 个字符。 */
export function titleProblem(raw: string): string | null {
  const title = raw.trim();
  if (!title) return t.quick.empty;
  return title.length > MAX_TITLE ? t.quick.tooLong : null;
}

/** 中文输入法正在合成时的 Enter 只用来确认候选，不提交（isComposing，或 Safari 的 keyCode 229）。 */
export const confirmsComposition = (event: Pick<KeyboardEvent, "key" | "nativeEvent">): boolean => event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229);

/**
 * 标题下方的胶囊形快速添加栏：行内输入、可见的归属目标、详细新建入口、发送。
 * 创建失败时输入、目标和同一个意图键都保留，重试不会重复创建；成功后清空草稿。
 */
export function TaskQuickAdd({
  draft,
  onDraft,
  folderId,
  due,
  folders,
  readOnly,
  scope,
  onTarget,
  onDetailed,
  onCreated,
}: {
  draft: string;
  onDraft(value: string): void;
  /** 当前归属目标（根为 null）。 */
  folderId: string | null;
  due?: string | undefined;
  folders: readonly Folder[];
  readOnly: boolean;
  /** 草稿所属页面，切换页面时意图键重新生成。 */
  scope: string;
  onTarget(folderId: string | null): void;
  onDetailed(): void;
  onCreated(task: TaskDto): void;
}) {
  const engine = useEngine();
  const input = useRef<HTMLInputElement>(null);
  const intent = useRef<{ signature: string; key: string } | null>(null);
  const busy = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [choosing, setChoosing] = useState(false);
  const chooser = useRef<HTMLSelectElement>(null);
  const targetId = useId();
  const errorId = useId();
  const title = draft.trim();
  const problem = draft.length > 0 ? titleProblem(draft) : null;
  const target = folders.find(({ id }) => id === folderId);
  const targetName = folderId === null ? t.folderRoot : (target?.path.join(" / ") ?? t.folderMissing);

  async function submit() {
    if (readOnly || busy.current || titleProblem(draft)) return;
    busy.current = true;
    setSending(true);
    setError("");
    const signature = JSON.stringify([scope, title, folderId, due ?? null]);
    if (intent.current?.signature !== signature) intent.current = { signature, key: createRequestId() };
    try {
      const created = await engine.call<TaskDto>("tasks.create", { title, folderId, ...(due && { due }) }, { write: true, intentKey: intent.current.key });
      intent.current = null;
      onDraft("");
      onCreated(created);
      input.current?.focus();
    } catch (cause) {
      // 输入、目标与意图键都保留，用户核实后可原样重试。
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <div className="tasks-entry">
      <form
        className="tasks-quick"
        data-testid="task-quick-add"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input
          ref={input}
          type="text"
          value={draft}
          aria-label={t.quick.label}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem || error ? errorId : undefined}
          placeholder={readOnly ? t.quick.readOnly : t.quick.placeholder}
          disabled={readOnly}
          enterKeyHint="send"
          data-testid="task-quick-title"
          onChange={(event) => {
            onDraft(event.currentTarget.value);
            setError("");
          }}
          onKeyDown={(event) => {
            if (confirmsComposition(event)) event.preventDefault();
          }}
        />
        <IconButton icon={SlidersHorizontal} label={t.quick.detailed} aria-haspopup="dialog" disabled={readOnly} data-testid="task-new" onClick={onDetailed} />
        <Button className="tasks-quick-target" icon={Folder} disabled={readOnly} aria-haspopup="dialog" aria-label={t.quick.target(targetName)} data-testid="task-quick-target" onClick={() => setChoosing(true)}>
          <span className="tasks-truncate">{targetName}</span>
        </Button>
        <button type="submit" className="tasks-quick-send" aria-label={t.quick.send} disabled={readOnly || sending || titleProblem(draft) !== null} data-testid="task-quick-send">
          <ArrowUp size={16} aria-hidden />
        </button>
      </form>
      {due ? (
        <p className="tasks-hint">
          截止日期：<time dateTime={due}>{due}</time>
        </p>
      ) : null}
      {problem || error ? (
        <p id={errorId} className="tasks-quick-problem" role="alert">
          {error || problem}
        </p>
      ) : null}
      {choosing ? (
        <Dialog
          open
          title={t.quick.targetTitle}
          description={t.quick.targetHint}
          testId="task-target-dialog"
          initialFocusRef={chooser}
          onClose={() => setChoosing(false)}
          actions={
            <Button variant="primary" onClick={() => setChoosing(false)}>
              {t.done}
            </Button>
          }
        >
          <label className="hu-field-label" htmlFor={targetId}>
            {t.quick.targetLabel}
          </label>
          <Select ref={chooser} id={targetId} value={folderId ?? ""} onChange={(event) => onTarget(event.currentTarget.value || null)}>
            <FolderOptions folders={folders} />
          </Select>
        </Dialog>
      ) : null}
    </div>
  );
}
