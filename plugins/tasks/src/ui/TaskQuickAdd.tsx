import { EntryInput, RoundSubmitButton } from "@huhu/ui/controls";
import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { AnchoredPopover, Button, IconButton, QuickEntryForm, Select } from "@huhu/ui";
import { createRequestId, useEngine } from "@huhu/workbench";
import { ArrowUp, Folder, Plus } from "lucide-react";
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

interface QuickAttempt {
  title: string;
  folderId: string | null;
  due: string | undefined;
  intentKey: string;
}

interface QuickDraft {
  text: string;
  revision: number;
  target?: string | null;
  attempt?: QuickAttempt | undefined;
  sending?: boolean;
  error?: string;
}

const EMPTY_DRAFT: QuickDraft = { text: "", revision: 0 };

export function useTaskQuickDrafts(onCreated: (task: TaskDto) => void) {
  const engine = useEngine();
  const [drafts, setDrafts] = useState<Record<string, QuickDraft>>({});
  const inFlight = useRef(new Set<string>());

  function update(scope: string, change: (draft: QuickDraft) => QuickDraft) {
    setDrafts((current) => ({ ...current, [scope]: change(current[scope] ?? EMPTY_DRAFT) }));
  }

  function forPage(scope: string, defaultTarget: string | null, due: string | undefined, readOnly: boolean) {
    const draft = drafts[scope] ?? EMPTY_DRAFT;
    const target = draft.target === undefined ? defaultTarget : draft.target;
    const folderId = draft.attempt ? draft.attempt.folderId : target;
    return {
      draft: draft.text,
      folderId,
      due: draft.attempt ? draft.attempt.due : due,
      sending: Boolean(draft.sending),
      isSending: () => inFlight.current.has(scope),
      error: draft.error ?? "",
      onDraft: (text: string) => update(scope, (current) => ({ ...current, text, revision: current.revision + 1, attempt: current.attempt?.title === text.trim() ? current.attempt : undefined, error: "" })),
      onTarget: (target: string | null) => update(scope, (current) => ({ ...current, target, revision: current.revision + 1, attempt: undefined, error: "" })),
      clearSubmittedText: () => update(scope, (current) => (current.revision === draft.revision ? { ...current, text: "", revision: current.revision + 1, attempt: undefined, error: "" } : current)),
      async onSubmit() {
        if (readOnly || inFlight.current.has(scope) || titleProblem(draft.text)) return;
        inFlight.current.add(scope);
        const attempt = draft.attempt ?? { title: draft.text.trim(), folderId, due, intentKey: createRequestId() };
        update(scope, (current) => ({ ...current, sending: true, ...(current.revision === draft.revision && { attempt, error: "" }) }));
        try {
          const { title, folderId, due, intentKey } = attempt;
          const created = await engine.call<TaskDto>("tasks.create", { title, folderId, ...(due && { due }) }, { write: true, intentKey });
          update(scope, (current) => (current.attempt === attempt ? { ...current, text: "", revision: current.revision + 1, attempt: undefined } : current));
          onCreated(created);
        } catch (cause) {
          const error = cause instanceof Error ? cause.message : String(cause);
          update(scope, (current) => (current.attempt === attempt ? { ...current, error } : current));
        } finally {
          inFlight.current.delete(scope);
          update(scope, (current) => ({ ...current, sending: false }));
        }
      },
    };
  }

  return forPage;
}

/**
 * 标题下方的快速添加栏：行内输入、可见的归属目标、详细新建入口、发送。
 * 创建失败时输入、目标和同一个意图键都保留，重试不会重复创建；成功后清空草稿。
 */
export function TaskQuickAdd({
  draft,
  sending,
  error,
  onSubmit,
  onDraft,
  folderId,
  due,
  folders,
  readOnly,
  onTarget,
  onDetailed,
}: {
  draft: string;
  sending: boolean;
  error: string;
  onSubmit(): void;
  onDraft(value: string): void;
  /** 当前归属目标（根为 null）。 */
  folderId: string | null;
  due?: string | undefined;
  folders: readonly Folder[];
  readOnly: boolean;
  onTarget(folderId: string | null): void;
  onDetailed(): void;
}) {
  const [choosing, setChoosing] = useState(false);
  const composing = useRef(false);
  const title = useRef<HTMLInputElement>(null);
  const targetButton = useRef<HTMLButtonElement>(null);
  const targetPopupId = useId();
  const targetId = useId();
  const errorId = useId();
  const dueId = useId();
  const problem = draft.length > 0 ? titleProblem(draft) : null;
  const target = folders.find(({ id }) => id === folderId);
  // The button shows the folder's own name, as a narrow bar would cut a full path down to its first segment; the
  // accessible name and tooltip keep the whole path so folders with the same name stay distinguishable.
  const targetName = folderId === null ? t.folderRoot : (target?.name ?? t.folderMissing);
  const targetPath = folderId === null ? t.folderRoot : (target?.path.join(" / ") ?? t.folderMissing);

  return (
    <div className="tasks-entry">
      <QuickEntryForm
        data-testid="task-quick-add"
        onSubmit={(event) => {
          event.preventDefault();
          if (readOnly || sending || composing.current || titleProblem(draft)) return;
          title.current?.focus({ preventScroll: true });
          onSubmit();
        }}
      >
        <IconButton icon={Plus} label={t.create} aria-haspopup="dialog" disabled={readOnly || sending} data-testid="task-new" onClick={() => !composing.current && onDetailed()} />
        <EntryInput
          variant="inset"
          ref={title}
          type="text"
          value={draft}
          aria-label={t.quick.label}
          aria-invalid={problem ? true : undefined}
          aria-describedby={[due && dueId, (problem || error) && errorId].filter(Boolean).join(" ") || undefined}
          placeholder={readOnly ? t.quick.readOnly : due ? `${due} · ${t.quick.placeholder}` : t.quick.placeholder}
          disabled={readOnly}
          enterKeyHint="send"
          data-testid="task-quick-title"
          onChange={(event) => onDraft(event.currentTarget.value)}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.repeat || composing.current || confirmsComposition(event))) event.preventDefault();
          }}
        />
        <span className="tasks-quick-target">
          <Button
            ref={targetButton}
            layout="pill"
            icon={Folder}
            disabled={readOnly}
            aria-expanded={choosing && !readOnly}
            aria-controls={choosing && !readOnly ? targetPopupId : undefined}
            aria-label={t.quick.target(targetPath)}
            title={targetPath}
            data-testid="task-quick-target"
            onClick={() => setChoosing((open) => !open)}
          >
            <span className="tasks-truncate">{targetName}</span>
          </Button>
        </span>
        <RoundSubmitButton diameter={32} icon={ArrowUp} label={t.quick.send} aria-busy={sending} disabled={readOnly || sending || titleProblem(draft) !== null} data-testid="task-quick-send" />
      </QuickEntryForm>
      {due ? (
        <span id={dueId} hidden>
          截止日期：{due}
        </span>
      ) : null}
      {problem || error ? (
        <p id={errorId} className="tasks-quick-problem" role="alert">
          {error || problem}
        </p>
      ) : null}
      <AnchoredPopover anchor={targetButton.current} returnFocus={targetButton.current} open={choosing && !readOnly} onOpenChange={setChoosing} align="end" id={targetPopupId} variant="field" data-testid="task-target-popover">
        <label className="hu-field-label" htmlFor={targetId}>
          {t.quick.targetLabel}
        </label>
        <Select
          id={targetId}
          data-popover-focus=""
          value={folderId ?? ""}
          onChange={(event) => {
            onTarget(event.currentTarget.value || null);
            setChoosing(false);
          }}
        >
          <FolderOptions folders={folders} />
        </Select>
      </AnchoredPopover>
    </div>
  );
}
