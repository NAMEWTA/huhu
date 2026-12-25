import { EntryInput, RoundSubmitButton } from "@huhu/ui/controls";
import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { AnchoredPopover, Button, IconButton, QuickEntryForm, Select } from "@huhu/ui";
import { createRequestId, randomUuidV4, useEngine } from "@huhu/workbench";
import { ArrowUp, Folder, Plus } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent } from "react";
import { z } from "zod";
import {
  CreateIntent,
  draftSessionActive,
  pendingCreate,
  taskReceipt,
  useTaskDraft,
  useQuickDraftFailed,
  type QuickSource,
} from "./task-drafts.js";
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
export const confirmsComposition = (event: Pick<KeyboardEvent, "key" | "nativeEvent">): boolean =>
  event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229);

const QuickRecord = z.object({
  text: z.string(),
  revision: z.string(),
  target: z.string().nullable().optional(),
  attempt: CreateIntent.extend({
    title: z.string(),
    folderId: z.string().nullable(),
    due: z.string().optional(),
  }).optional(),
});
type QuickDraft = z.infer<typeof QuickRecord> & { sending?: boolean; error?: string };
const EMPTY_DRAFT: QuickDraft = { text: "", revision: "" };

export function useTaskQuickDraft(
  scope: string,
  defaultTarget: string | null,
  due: string | undefined,
  readOnly: boolean,
  onCreated: (task: TaskDto) => void,
) {
  const engine = useEngine();
  const resource = "tasks-quick/" + scope;
  const { ready, initial, persist, error, retry } = useTaskDraft(engine, resource);
  const failed = useQuickDraftFailed(engine);
  const operations = useRef(new Map<string, symbol>());
  useLayoutEffect(() => {
    const owners = operations.current;
    return () => owners.clear();
  }, [engine, engine.endpoint, engine.connectionGeneration]);
  const drafts = useRef(new Map<string, QuickDraft>());
  const writable = useRef(!readOnly);
  useLayoutEffect(() => {
    writable.current = !readOnly;
    return () => {
      writable.current = false;
    };
  }, [readOnly]);
  const [, refresh] = useReducer((n) => n + 1, 0);
  useLayoutEffect(() => {
    if (!ready || drafts.current.has(scope)) return;
    try {
      drafts.current.set(scope, initial ? QuickRecord.parse(JSON.parse(initial)) : EMPTY_DRAFT);
    } catch {
      drafts.current.set(scope, { ...EMPTY_DRAFT, error: "无法读取快速任务草稿，请检查本机存储。" });
    }
    refresh();
  }, [ready, scope, initial]);
  const draft = drafts.current.get(scope) ?? EMPTY_DRAFT;
  const update = useCallback(
    (change: (current: QuickDraft) => QuickDraft) => {
      const current = drafts.current.get(scope) ?? EMPTY_DRAFT;
      const next = change(current);
      if (next === current) return Promise.resolve(true);
      drafts.current.set(scope, next);
      refresh();
      const { text, revision, target, attempt } = next;
      return persist(text || attempt || target !== undefined ? { text, revision, target, attempt } : null, revision);
    },
    [persist, scope],
  );
  const isSending = useCallback(
    () => !ready || !!drafts.current.get(scope)?.sending || !!drafts.current.get(scope)?.attempt,
    [ready, scope],
  );
  const source = useMemo(
    () => (draft.text ? { resource, revision: draft.revision } : undefined),
    [draft.text, draft.revision, resource],
  );
  const clearSubmittedText = useCallback(
    (source: QuickSource | undefined) =>
      update((current) =>
        source?.resource === resource && current.revision === source.revision && !current.attempt
          ? { ...current, text: "", revision: randomUuidV4(), error: "" }
          : current,
      ),
    [resource, update],
  );
  const folderId = draft.attempt ? draft.attempt.folderId : draft.target === undefined ? defaultTarget : draft.target;
  return {
    draft: draft.text,
    folderId,
    due: draft.attempt ? draft.attempt.due : due,
    sending: Boolean(draft.sending),
    loading: !ready || !drafts.current.has(scope),
    retryRead: error && !ready ? retry : undefined,
    checking: !!draft.attempt,
    isSending,
    error:
      error ||
      (failed && "快速任务草稿尚未保存。连接恢复后会自动重试，请先保留当前页面。") ||
      draft.error ||
      (draft.attempt && !draft.sending ? `请先核对「${draft.attempt.title}」，查不到原操作时将重试创建。` : ""),
    onDraft: (text: string) => update((current) => ({ ...current, text, revision: randomUuidV4(), error: "" })),
    onTarget: (target: string | null) =>
      update((current) => ({ ...current, target, revision: randomUuidV4(), error: "" })),
    source,
    clearSubmittedText,
    async onSubmit() {
      if (!ready || readOnly || drafts.current.get(scope)?.sending || (!draft.attempt && titleProblem(draft.text)))
        return;
      const attempt = draft.attempt ?? { title: draft.text.trim(), folderId, due, intentKey: createRequestId() };
      const token = Symbol();
      operations.current.set(resource, token);
      const owns = () => operations.current.get(resource) === token && draftSessionActive(engine);
      let submitted = false;
      try {
        if (!(await update((current) => ({ ...current, sending: true, attempt, error: "" })))) return;
        if (!owns()) return;
        const saved = draft.attempt ? await taskReceipt(engine, "tasks.create", attempt, undefined, owns) : undefined;
        if (!owns()) return;
        if (saved === null) {
          await update((current) => ({
            ...current,
            attempt: undefined,
            error: "原创建操作已失败，请检查草稿后重新提交。",
          }));
          return;
        }
        if (!saved && !writable.current) return;
        submitted = !saved;
        const created =
          saved ??
          (await engine.call<TaskDto>(
            "tasks.create",
            { title: attempt.title, folderId: attempt.folderId, ...(attempt.due && { due: attempt.due }) },
            { write: true, intentKey: attempt.intentKey },
          ));
        if (!owns()) return;
        await update((current) => ({
          ...current,
          attempt: undefined,
          ...(current.text.trim() === attempt.title &&
            current.target === draft.target && { text: "", revision: randomUuidV4() }),
        }));
        if (owns()) onCreated(created);
      } catch (cause) {
        if (!owns()) return;
        const failure = cause instanceof Error ? cause.message : String(cause);
        const pending = submitted ? pendingCreate(attempt, cause) : attempt;
        await update((current) => ({
          ...current,
          attempt: pending ? { ...attempt, ...pending } : undefined,
          error: failure,
        }));
      } finally {
        const entry = drafts.current.get(scope);
        if (entry && owns()) {
          operations.current.delete(resource);
          entry.sending = false;
          refresh();
        }
      }
    },
  };
}

/**
 * 标题下方的快速添加栏：行内输入、可见的归属目标、详细新建入口、发送。
 * 创建失败时输入、目标和同一个意图键都保留，重试不会重复创建；成功后清空草稿。
 */
export function TaskQuickAdd({
  draft,
  sending,
  checking,
  loading,
  retryRead,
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
  checking: boolean;
  loading: boolean;
  retryRead: (() => void) | undefined;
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
          if (loading || readOnly || sending || composing.current || (!checking && titleProblem(draft))) return;
          title.current?.focus({ preventScroll: true });
          onSubmit();
        }}
      >
        <IconButton
          icon={Plus}
          label={t.create}
          aria-haspopup="dialog"
          disabled={loading || checking || readOnly || sending}
          data-testid="task-new"
          onClick={() => !composing.current && onDetailed()}
        />
        <EntryInput
          variant="inset"
          ref={title}
          type="text"
          value={draft}
          aria-label={t.quick.label}
          aria-invalid={problem ? true : undefined}
          aria-describedby={[due && dueId, (problem || error) && errorId].filter(Boolean).join(" ") || undefined}
          placeholder={readOnly ? t.quick.readOnly : due ? `${due} · ${t.quick.placeholder}` : t.quick.placeholder}
          disabled={readOnly || loading}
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
            if (event.key === "Enter" && (event.repeat || composing.current || confirmsComposition(event)))
              event.preventDefault();
          }}
        />
        <span className="tasks-quick-target">
          <Button
            ref={targetButton}
            layout="pill"
            icon={Folder}
            disabled={readOnly || loading}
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
        <RoundSubmitButton
          diameter={32}
          icon={ArrowUp}
          label={checking ? "核对并重试创建" : t.quick.send}
          aria-busy={sending}
          disabled={loading || readOnly || sending || (!checking && titleProblem(draft) !== null)}
          data-testid="task-quick-send"
        />
      </QuickEntryForm>
      {retryRead ? <Button onClick={retryRead}>重新读取草稿</Button> : null}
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
      <AnchoredPopover
        anchor={targetButton.current}
        returnFocus={targetButton.current}
        open={choosing && !readOnly}
        onOpenChange={setChoosing}
        align="end"
        id={targetPopupId}
        variant="field"
        data-testid="task-target-popover"
      >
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
