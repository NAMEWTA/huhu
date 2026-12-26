import type { TaskDto } from "@huhu/contracts";
import { Banner, ConflictResolver, CopyFeedbackButton, KeyValueGrid, Segmented } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { Bot, User } from "lucide-react";
import type { FocusEvent, ReactNode } from "react";
import { draftFromTask, type TaskDraft } from "../shared/draft.js";
import { mergeDetail } from "./detail-draft.js";
import { conflictFields } from "./task-fields.js";
import { t } from "./i18n.js";
import type { TaskEditorFields } from "./TaskEditorFields.js";
import type { EditorDraft, TaskEditorComparison, TaskEditorProps, TaskEditorSet } from "./task-editor-types.js";

/** Inline task form: original actual nodes/refs remain under the caller's React owner. */
export function renderTaskEditorInline({
  start, detail, draft, writable, recovery, slotReady, comparison, conflict, saving, failure,
  problems, unresolved, dirty, storageBanner, exportNotice, rescue, checkingRecovery, reviewLater,
  fieldsView, onCompositionStart, onCompositionEnd, set, exportDraft, copyDraft, discardLocalChanges,
  inspectRecovery, deleteRecoveredDraft, save, setReviewLater, cancelLeave, restore, resolveConflict, blur,
  folders,
}: {
  start: TaskDto;
  detail: NonNullable<TaskEditorProps["detail"]>;
  draft: EditorDraft;
  writable: boolean;
  recovery: string | null;
  slotReady: boolean;
  comparison: TaskEditorComparison | null;
  conflict: TaskDto | null;
  saving: boolean;
  failure: string | null;
  problems: string[];
  unresolved: boolean;
  dirty: boolean;
  storageBanner: ReactNode;
  exportNotice: string | null;
  rescue: EditorDraft | null;
  checkingRecovery: boolean;
  reviewLater: boolean;
  fieldsView: TaskEditorFields;
  onCompositionStart(): void;
  onCompositionEnd(): void;
  set: TaskEditorSet;
  exportDraft(): Promise<void>;
  copyDraft(): Promise<boolean>;
  discardLocalChanges(): void;
  inspectRecovery(): Promise<void>;
  deleteRecoveredDraft(): Promise<void>;
  save(): Promise<boolean>;
  setReviewLater(value: boolean): void;
  cancelLeave(): void;
  restore(submit: boolean): void;
  resolveConflict(acceptRemote: boolean): void;
  blur(event: FocusEvent<HTMLElement>): void;
  folders: TaskEditorProps["folders"];
}) {
  const { titleField, folderField, tagsField, dates, bodyField, fields } = fieldsView;
  const blocked = !writable || !!recovery || !slotReady;
  const latestConflict = comparison?.latest ?? conflict;
  const local = comparison?.draft ?? draft;
  const proposed = conflict ? mergeDetail(start, draft, conflict).draft : local;
  return (
    <div
      className="tasks-editor tasks-inline-editor"
      data-testid="task-detail-editor"
      role="group"
      aria-label={t.editor.editTitle}
      onCompositionStartCapture={onCompositionStart}
      onCompositionEndCapture={onCompositionEnd}
    >
      <div className="tasks-edit-bar">
        <div inert={blocked || detail.locked} aria-disabled={blocked || detail.locked}>
          <Segmented<TaskDraft["type"]>
            label="执行方式"
            testId="task-mode"
            value={draft.type}
            options={[
              { value: "human", label: "个人待办", icon: User },
              { value: "agent", label: "Agent 执行", icon: Bot },
            ]}
            onChange={(mode) => {
              if (!blocked && !detail.locked) set("type", mode);
            }}
          />
        </div>
        <span role="status" data-testid="task-save-state">
          {saving
            ? "保存中…"
            : failure || conflict || recovery || problems.length || unresolved
              ? "待处理"
              : dirty
                ? "编辑中"
                : "已保存"}
        </span>
        {detail.actions}
      </div>
      {detail.lockReason}
      {storageBanner}
      {exportNotice && (
        <Banner action={<Button onClick={() => void exportDraft()}>另存完整草稿</Button>}>
          <span role="status">{exportNotice}</span>
        </Banner>
      )}
      {!writable && (
        <Banner
          tone="danger"
          action={
            <>
              <CopyFeedbackButton label="复制本地修改" text="复制本地修改" onCopy={copyDraft} />
              <Button
                disabled={saving}
                onClick={discardLocalChanges}
              >
                放弃本地修改
              </Button>
            </>
          }
        >
          任务已删除或变为只读。请复制未保存的内容。
        </Banner>
      )}
      {recovery && writable && (
        <section aria-label="本机任务草稿">
          <Banner tone="blue">本机有尚未确认的任务草稿。请核对原操作和最新版本。</Banner>
          <Button disabled={checkingRecovery} onClick={() => void inspectRecovery()}>
            核对草稿与原操作
          </Button>
          {!comparison && rescue ? (
            <CopyFeedbackButton label="复制本地修改" text="复制本地修改" onCopy={copyDraft} />
          ) : null}
          <Button
            disabled={checkingRecovery}
            onClick={deleteRecoveredDraft}
          >
            删除本机草稿
          </Button>
        </section>
      )}
      {failure && (
        <Banner
          tone="danger"
          action={
            !recovery && !conflict ? (
              <Button disabled={saving || !writable} onClick={() => void save()}>
                重试
              </Button>
            ) : undefined
          }
        >
          {failure}
        </Banner>
      )}
      {latestConflict && writable && (
        <section aria-label="版本冲突">
          {reviewLater ? (
            <Button onClick={() => setReviewLater(false)}>继续核对版本</Button>
          ) : (
            <>
              <h3>核对最新版本</h3>
              <KeyValueGrid items={[{ label: "最新版本", value: latestConflict.version, truncate: true }]} />
              <ConflictResolver
                fields={conflictFields(proposed, draftFromTask(latestConflict), folders)}
                loading={saving || checkingRecovery}
                onCopy={copyDraft}
                onCancel={cancelLeave}
                onResubmit={() => (comparison ? restore(true) : resolveConflict(false))}
              />
              {comparison ? (
                <Button onClick={() => restore(false)}>恢复到编辑器</Button>
              ) : (
                <Button disabled={saving} onClick={() => resolveConflict(true)}>
                  采用新版
                </Button>
              )}
            </>
          )}
        </section>
      )}
      <div className="tasks-detail-head">
        {detail.completion}
        <div className="tasks-detail-name" onBlur={blur}>
          <fieldset disabled={blocked}>{titleField}</fieldset>
        </div>
        {detail.status}
      </div>
      <div className="tasks-props" data-testid="detail-props">
        <fieldset disabled={blocked}>{folderField}</fieldset>
        <fieldset disabled={blocked} onBlur={blur}>
          {tagsField}
        </fieldset>
        <fieldset disabled={blocked}>{dates}</fieldset>
        {detail.reminders}
      </div>
      <fieldset disabled={blocked} onBlur={blur}>
        {bodyField}
      </fieldset>
      {detail.dependencies}
      <fieldset disabled={blocked}>{fields}</fieldset>
    </div>
  );
}
