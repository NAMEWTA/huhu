import type { TaskDto } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Banner, ConfirmDialog, FormDialog } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import type { ReactNode, RefObject } from "react";
import { t } from "./i18n.js";
import type { CreateIntent } from "./task-drafts.js";
import type { EditorDraft, TaskEditorProps } from "./task-editor-types.js";

/** Create/continuation form, not a new React component or a second write owner. */
export function renderTaskEditorCreate({
  open,
  saving,
  confirmDiscard,
  onClosed,
  titleInput,
  failure,
  creating,
  requestClose,
  save,
  slotReady,
  draftInvalid,
  writable,
  storageBanner,
  reminderTask,
  setConfirmDiscard,
  abandonContinuation,
  scheduleZone,
  draft,
  restored,
  checkpointOnBlur,
  fields,
  slotError,
  discardReminderRecord,
}: {
  open: boolean;
  saving: boolean;
  confirmDiscard: boolean;
  onClosed: TaskEditorProps["onClosed"];
  titleInput: RefObject<HTMLInputElement | null>;
  failure: string | null;
  creating: CreateIntent | null;
  requestClose(): Promise<void>;
  save(): Promise<boolean>;
  slotReady: boolean;
  draftInvalid: boolean;
  writable: boolean;
  storageBanner: ReactNode;
  reminderTask: TaskDto | "missing" | null;
  setConfirmDiscard(value: boolean): void;
  abandonContinuation(): Promise<void>;
  scheduleZone: string | null;
  draft: EditorDraft;
  restored: boolean;
  checkpointOnBlur(): void;
  fields: ReactNode;
  slotError: string;
  discardReminderRecord(): Promise<void>;
}) {
  const form = (
    <FormDialog
      open={open}
      busy={saving || confirmDiscard}
      dismissOnBackdrop
      {...(onClosed && { onClosed })}
      compact
      layout="small-form"
      testId="task-editor"
      title={t.editor.newTitle}
      initialFocusRef={titleInput}
      error={failure ? (creating?.taskId ? failure : `${t.editor.saveFailed}：${failure}`) : null}
      onClose={requestClose}
      onSubmit={(event) => event.preventDefault()}
      actions={() => (
        <>
          <Button onClick={requestClose}>{t.editor.cancel}</Button>
          <Button
            type="button"
            onClick={() => void save()}
            variant="primary"
            disabled={!slotReady || draftInvalid || !writable}
            loading={saving}
            data-form-commit=""
            data-testid="task-save"
          >
            {creating?.taskId ? "核对并续办提醒" : creating ? "核对并重试创建" : t.editor.save}
          </Button>
        </>
      )}
      main={
        <>
          {storageBanner}
          {creating?.taskId ? (
            <Banner
              action={
                reminderTask === "missing" ? (
                  <Button disabled={saving} onClick={() => setConfirmDiscard(true)}>
                    放弃续办记录
                  </Button>
                ) : (
                  reminderTask && (
                    <Button disabled={saving} onClick={abandonContinuation}>
                      放弃续办提醒并打开任务
                    </Button>
                  )
                )
              }
            >
              {reminderTask === "missing" ? "本地仍保留续办记录。" : "任务已创建，将先核对已有提醒。"}原提醒时间为{" "}
              {scheduleZone
                ? formatVaultInstant(draft.reminderAt, scheduleZone, { includeYear: true })
                : draft.reminderAt}
              。
            </Banner>
          ) : creating ? (
            <Banner>将先核对原操作。若未查到记录，会沿用原标识重试创建。创建成功后会核对随单提醒。</Banner>
          ) : restored ? (
            <Banner tone="blue">已恢复本机草稿，确认保存后才会创建任务。</Banner>
          ) : null}
          <div
            className="tasks-editor"
            inert={!slotReady || draftInvalid || saving || !!creating || !writable}
            onBlur={checkpointOnBlur}
          >
            {fields}
          </div>
        </>
      }
    />
  );
  return (
    <>
      {form}
      <ConfirmDialog
        open={open && confirmDiscard}
        testId="task-discard-reminder"
        title="放弃续办记录？"
        confirmLabel="确认放弃"
        danger
        loading={saving}
        error={slotError ? "无法删除本地续办记录，请检查本机存储后重试。" : null}
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => void discardReminderRecord()}
      >
        <p>仅删除本机保存的「{draft.title}」提醒续办记录。任务和已有提醒不受影响，放弃后无法再从这里续办。</p>
      </ConfirmDialog>
    </>
  );
}
