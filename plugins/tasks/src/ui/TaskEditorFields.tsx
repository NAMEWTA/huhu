import { Button } from "@huhu/ui/controls";
import { Combobox, Field, Select } from "@huhu/ui";
import { CalendarDateField, DateTimeField } from "@huhu/ui/date-controls";
import { WorkbenchTimeZoneStatus, type useWorkbenchTimeZone } from "@huhu/workbench";
import type { TaskDto } from "@huhu/contracts";
import type { RichEditorPort } from "@huhu/editor/rich";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { TaskExecutionFields, type useTaskExecutionSetup } from "./TaskExecutionFields.js";
import { TaskEditorTagField } from "./TaskEditorTagField.js";
import { FolderOptions } from "./TaskFolderEditor.js";
import { t } from "./i18n.js";
import { confirmsComposition } from "./TaskQuickAdd.js";
import type { dependencyChoices } from "./TaskDependencyPanel.js";
import { TaskMarkdownInput } from "./compact.js";
import type { EditorDraft, TaskEditorProps, TaskEditorSet, TaskEditorSetDraft } from "./task-editor-types.js";

/** Construct the existing form elements; the caller owns all draft/IME refs and actions.
 * No component boundary, hooks, retained local draft or changed field identity. */
export function taskEditorFields({
  start,
  draft,
  folders,
  problems,
  err,
  titleInput,
  composingTitle,
  titleId,
  folderFieldId,
  typeId,
  tagId,
  tagInput,
  composingTag,
  setTagInput,
  setDirty,
  addTag,
  connectBodyPort,
  onOpenPath,
  timeZone,
  candidates,
  planning,
  planId,
  reminderUnresolved,
  setPlanning,
  prerequisites,
  scheduleZone,
  canRemind,
  setReminderUnresolved,
  execution,
  detail,
  spaceId,
  providerId,
  targetId,
  setDispatchUnresolved,
  set,
  setDraft,
  setProblems,
}: {
  start: TaskDto | null;
  draft: EditorDraft;
  folders: TaskEditorProps["folders"];
  problems: string[];
  err(key: string): string | null;
  titleInput: RefObject<HTMLInputElement | null>;
  composingTitle: RefObject<boolean>;
  titleId: string;
  folderFieldId: string;
  typeId: string;
  tagId: string;
  tagInput: string;
  composingTag: RefObject<boolean>;
  setTagInput(value: string): void;
  setDirty(value: boolean): void;
  addTag(value: string): void;
  connectBodyPort(port: RichEditorPort | null): void;
  onOpenPath: TaskEditorProps["onOpenPath"];
  timeZone: ReturnType<typeof useWorkbenchTimeZone>;
  candidates: TaskEditorProps["candidates"];
  planning: boolean;
  planId: string;
  reminderUnresolved: boolean;
  setPlanning(value: boolean): void;
  prerequisites: ReturnType<typeof dependencyChoices>;
  scheduleZone: string | null;
  canRemind: boolean | undefined;
  setReminderUnresolved(value: boolean): void;
  execution: ReturnType<typeof useTaskExecutionSetup>;
  detail: TaskEditorProps["detail"];
  spaceId: string;
  providerId: string;
  targetId: string;
  setDispatchUnresolved(value: boolean): void;
  set: TaskEditorSet;
  setDraft: TaskEditorSetDraft;
  setProblems: Dispatch<SetStateAction<string[]>>;
}) {
  const titleField = (
    <Field label={t.editor.name} htmlFor={titleId} error={err("title")}>
      <input
        ref={titleInput}
        id={titleId}
        aria-required="true"
        aria-invalid={problems.includes("title")}
        aria-describedby={err("title") ? `${titleId}-error` : undefined}
        {...(start && { className: "hu-input-heading", "data-testid": "detail-title", "data-detail-focus": true })}
        value={draft.title}
        maxLength={200}
        onChange={(event) => set("title", event.target.value)}
        onCompositionStart={() => {
          composingTitle.current = true;
        }}
        onCompositionEnd={() => {
          composingTitle.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            if (!start || composingTitle.current || confirmsComposition(event)) event.preventDefault();
            else if (start) {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }
        }}
        placeholder={t.editor.namePlaceholder}
      />
    </Field>
  );
  const folderField = (
    <Field label={t.editor.folder} htmlFor={folderFieldId} layout={start ? "inline" : undefined}>
      <Select
        id={folderFieldId}
        value={draft.folderId ?? ""}
        onChange={(event) => set("folderId", event.currentTarget.value || null)}
        data-testid="task-folder"
      >
        {draft.folderId && !folders.some(({ id }) => id === draft.folderId) ? (
          <option value={draft.folderId} disabled>
            分类不存在
          </option>
        ) : null}
        <FolderOptions folders={folders} />
      </Select>
    </Field>
  );
  const typeField = (
    <Field label={t.editor.type} htmlFor={typeId}>
      <Select
        id={typeId}
        value={draft.type}
        onChange={(event) => set("type", event.target.value === "agent" ? "agent" : "human")}
        data-testid="task-type"
      >
        <option value="human">{t.editor.human}</option>
        <option value="agent">{t.editor.agent}</option>
      </Select>
    </Field>
  );
  const tagsField = (
    <TaskEditorTagField
      id={tagId}
      editing={!!start}
      tags={draft.tags}
      input={tagInput}
      composing={composingTag}
      onTags={(tags) => set("tags", tags)}
      onInput={(value) => {
        setTagInput(value);
        setDirty(true);
      }}
      onAdd={addTag}
    />
  );
  const dates = (
    <>
      <WorkbenchTimeZoneStatus status={timeZone} />
      <CalendarDateField
        label={t.editor.due}
        showLabel
        value={draft.due}
        onChange={(value) => set("due", value)}
        data-testid="task-due"
      />
    </>
  );
  const bodyField = (
    <Field label={t.editor.body} help={t.editor.bodyHint}>
      <div className="tasks-body-editor" data-task-body-editor="" data-testid="task-body">
        <TaskMarkdownInput
          id={`task-body-${start?.id ?? "new"}`}
          value={draft.body}
          onChange={(v) => set("body", v)}
          onPort={connectBodyPort}
          {...(onOpenPath && { onOpen: onOpenPath })}
          placeholder={t.editor.bodyLabel}
        />
      </div>
    </Field>
  );
  const fields = (
    <>
      {" "}
      {!start && (
        <>
          {titleField}
          {bodyField}
          {folderField}
          {tagsField}
          {dates}
          {typeField}
        </>
      )}
      {!start && candidates ? (
        <>
          <Button
            variant="ghost"
            aria-expanded={planning}
            aria-controls={planId}
            disabled={reminderUnresolved}
            onClick={() => setPlanning(!planning)}
            data-testid="task-planning"
          >
            前置任务与提醒{draft.prerequisiteId ? " · 已选前置" : ""}
            {draft.reminderAt ? " · 已设时间" : ""}
          </Button>
          <section id={planId} hidden={!planning}>
            {planning ? (
              <div className="tasks-create-plan">
                <div className="tasks-dependency-picker">
                  <span className="hu-field-label">前置任务</span>
                  <Combobox
                    label="前置任务"
                    placeholder="按分类或标题搜索"
                    options={prerequisites}
                    value={draft.prerequisiteId ?? ""}
                    onChange={(id) => set("prerequisiteId", id)}
                  />
                  {draft.prerequisiteId ? (
                    <Button variant="ghost" onClick={() => set("prerequisiteId", "")}>
                      清除前置
                    </Button>
                  ) : null}
                </div>
                <DateTimeField
                  label="提醒时间"
                  showLabel
                  name="reminderAt"
                  data-testid="task-create-reminder"
                  field={{ kind: "instant", value: draft.reminderAt ?? null }}
                  timeZone={scheduleZone}
                  disabled={!timeZone.zone || !scheduleZone || !canRemind}
                  onUnresolvedChange={setReminderUnresolved}
                  onChange={(next) => {
                    if (next.kind === "instant") set("reminderAt", next.value);
                  }}
                />
                {draft.reminderAt && (!timeZone.zone || !canRemind) ? (
                  <Button variant="ghost" onClick={() => set("reminderAt", null)}>
                    清除提醒
                  </Button>
                ) : null}
                <p className="tasks-hint">
                  {canRemind ? "任务创建后单独保存提醒，可在任务详情管理。" : "当前会话无法创建提醒。"}
                </p>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
      {draft.type === "agent" ? (
        <TaskExecutionFields
          setup={execution}
          draft={draft}
          locked={detail?.locked === true}
          err={err}
          spaceId={spaceId}
          providerId={providerId}
          targetId={targetId}
          scheduleZone={scheduleZone}
          timeZoneReady={!!timeZone.zone}
          onUnresolved={setDispatchUnresolved}
          set={set}
          setDraft={setDraft}
          setProblems={setProblems}
        />
      ) : null}
    </>
  );

  return { titleField, folderField, tagsField, dates, bodyField, fields };
}

export type TaskEditorFields = ReturnType<typeof taskEditorFields>;
