import { TASK_AUTOMATION_ACTIONS, type ActionDescriptor } from "@huhu/contracts";
import { AnchoredPopover, Button, Dialog, Select } from "@huhu/ui";
import { useCapability, useEngine, useDraftDismissal, type ModuleProps } from "@huhu/workbench";
import { useCallback, useId, useRef, useState } from "react";
import { PlanDraftFields } from "./PlanDraftFields.js";

const templates = [
  { title: "一次性任务提醒", action: TASK_AUTOMATION_ACTIONS.reminder, values: { "trigger.kind": "once" } },
  {
    title: "发布检查派遣",
    action: TASK_AUTOMATION_ACTIONS.template,
    values: { "trigger.kind": "cron", "trigger.expression": "0 9 * * 1-5" },
  },
];

export function NewPlanDialog({
  actions,
  close,
  saved,
  open = true,
  onClosed,
  registerLeaveGuard,
}: {
  actions: ActionDescriptor[];
  close(): void;
  saved(id: string): void;
  open?: boolean;
  onClosed?(): void;
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
}) {
  const actionLabel = useId();
  const { vaultId: draftVault } = useEngine();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  const [id, setId] = useState(actions.find((action) => action.userCreationAllowed)?.actionId ?? "");
  const [template, setTemplate] = useState<number>();
  const [draftState, setDraftState] = useState({ dirty: false, saving: false, pending: false });
  // The owner advances this snapshot synchronously at the original form events.
  // React renders the same snapshots; the exit check never reads a delayed render.
  const currentDraft = useRef(draftState);
  const markChanged = useCallback(() => {
    if (currentDraft.current.dirty) return;
    const next = { ...currentDraft.current, dirty: true };
    currentDraft.current = next;
    setDraftState(next);
  }, []);
  const setSaving = useCallback((saving: boolean) => {
    if (currentDraft.current.saving === saving) return;
    const next = { ...currentDraft.current, saving };
    currentDraft.current = next;
    setDraftState(next);
  }, []);
  const setPending = useCallback((pending: boolean) => {
    if (currentDraft.current.pending === pending) return;
    const next = { ...currentDraft.current, pending };
    currentDraft.current = next;
    setDraftState(next);
  }, []);
  const captureCleanApproval = useCallback(() => {
    const approved = currentDraft.current;
    if (approved.dirty || approved.saving || approved.pending) return null;
    return () => currentDraft.current === approved;
  }, []);
  const { dirty, saving, pending } = draftState;
  const { dismiss, confirmation } = useDraftDismissal({
    dirty,
    enabled: open,
    locked: pending || saving,
    saving,
    close,
    registerLeaveGuard,
    captureCleanApproval,
  });
  const action = actions.find((item) => item.actionId === id && item.userCreationAllowed);
  const actionRef = useRef<HTMLSelectElement>(null);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const actionPicker = (
    <>
      <Button
        ref={setAnchor}
        aria-haspopup="dialog"
        aria-expanded={templatesOpen}
        disabled={pending || saving}
        onClick={() => setTemplatesOpen(!templatesOpen)}
      >
        从模板填入
      </Button>
      <AnchoredPopover
        anchor={anchor}
        open={open && templatesOpen}
        onOpenChange={setTemplatesOpen}
        align="start"
        autoFocus
        role="dialog"
        aria-label="选择计划模板"
        variant="panel"
      >
        <div className="automations-template-options">
          {templates.map((item, index) => (
            <Button
              key={item.action}
              variant="ghost"
              layout="item"
              disabled={pending || saving || !actions.some((a) => a.actionId === item.action && a.userCreationAllowed)}
              onClick={() => {
                setTemplatesOpen(false);
                setId(item.action);
                setTemplate(index);
                markChanged();
              }}
            >
              {item.title}
            </Button>
          ))}
        </div>
      </AnchoredPopover>
      <label>
        <span id={actionLabel}>动作</span>
        <Select
          ref={actionRef}
          aria-labelledby={actionLabel}
          value={id}
          disabled={pending || saving}
          onChange={(e) => {
            setId(e.currentTarget.value);
            setTemplate(undefined);
            markChanged();
          }}
        >
          {actions
            .filter((item) => item.userCreationAllowed)
            .map((item) => (
              <option key={item.actionId} value={item.actionId}>
                {item.title}
              </option>
            ))}
        </Select>
      </label>{" "}
    </>
  );
  return (
    <>
      <Dialog
        open={open}
        title="新建计划"
        wide
        initialFocusRef={actionRef}
        onClose={dismiss}
        busy={saving}
        {...(onClosed && { onClosed })}
      >
        {actionPicker}
        {action ? (
          <PlanDraftFields
            key={draftVault + ":" + action.actionId + ":" + template}
            writable={!vault.error && vault.data?.readOnly === false}
            locked={pending || saving}
            action={action}
            saved={saved}
            initial={template === undefined ? {} : (templates[template]?.values ?? {})}
            changed={markChanged}
            onPending={setPending}
            onBusy={setSaving}
          />
        ) : (
          <p>当前没有可创建计划的动作。</p>
        )}
      </Dialog>
      {confirmation}
    </>
  );
}
