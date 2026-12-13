import type { PlanListPageSchema } from "@huhu/contracts";
import { DisclosureSummary, Button, ScheduledInstantField } from "@huhu/ui";
import { AutomationPlanLink, PlanPreviewSave, SourcePlanFields, useCapability, useHasCapability, usePlanSubmission, useWorkbenchTimeZone, type ModuleProps } from "@huhu/workbench";
import { useState } from "react";
import type { z } from "zod";

type Choice = { draftId: string; revision: string; subject: string; sender: string; recipientSummary: string };
export function MailDraftPlans({ draftId, revision, writable, onNavigate }: { draftId: string; revision: string | null; writable: boolean; onNavigate: ModuleProps["onNavigate"] }) {
  const [at, setAt] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(1);
  const { zone } = useWorkbenchTimeZone();
  const canRead = useHasCapability("automations.plans.list");
  const canCreate = useHasCapability("automations.plans.createUser");
  const canConfirm = useHasCapability("mail.drafts.reconfirmSchedule");
  const plans = useCapability<z.infer<typeof PlanListPageSchema>>(
    "automations.plans.list",
    { limit: 100, sourcePlugin: "mail", actionId: "mail.draft.send", sourceObject: { kind: "mail-draft", id: draftId } },
    { enabled: canRead && !!revision },
  );
  const choice = useCapability<{ drafts: Choice[] }>("mail.drafts.automationChoices", { draftId }, { enabled: canRead && !!revision });
  const selected = choice.data?.drafts.find((d) => d.revision === revision);

  return (
    <details>
      <DisclosureSummary>定时发送</DisclosureSummary>
      {!canRead ? (
        <p>自动化计划不可用。</p>
      ) : !revision ? (
        <p>请先保存当前草稿，再确认发送版本。</p>
      ) : (
        <>
          {choice.error || plans.error ? <p role="alert">{(choice.error ?? plans.error)?.message}</p> : null}
          {selected ? (
            <p>
              确认版本 {selected.revision} · 发件账户 {selected.sender} · 收件人 {selected.recipientSummary}
            </p>
          ) : (
            <p>
              请重新读取可发送的已保存版本。<Button onClick={() => void choice.refetch()}>重新读取</Button>
            </p>
          )}
          {plans.data?.plans
            .filter((p) => p.state !== "retired")
            .map((p) => (
              <section key={p.planId} data-plan-id={p.planId}>
                <h4>{p.title}</h4>
                <p>{p.scheduleSummary}</p>
                <SourcePlanFields planId={p.planId} writable={writable} changed={plans.refetch} />
                {canConfirm && selected && <ConfirmDraft planId={p.planId} expectedRevision={p.revision} choice={selected} writable={writable} changed={plans.refetch} />}
                <AutomationPlanLink planId={p.planId} onNavigate={onNavigate} />
              </section>
            ))}
          {canCreate && writable && selected && (
            <>
              <ScheduledInstantField label="发送时间" timeZone={zone} value={at} onChange={setAt} />
              <label>
                有效发送窗口（分钟）
                <input type="number" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(Number(e.currentTarget.value))} />
              </label>
              <PlanPreviewSave
                scope={draftId}
                writable={writable}
                draft={
                  at && minutes >= 1 && minutes <= 1440
                    ? { actionId: "mail.draft.send", target: { kind: "mail-draft", id: draftId }, trigger: { kind: "once", at }, intent: "enabled", params: { draftId, confirmedRevision: selected.revision, sendWindowMinutes: minutes } }
                    : null
                }
                saved={() => {
                  setAt(null);
                  void plans.refetch();
                }}
              />
            </>
          )}
        </>
      )}
    </details>
  );
}

function ConfirmDraft({ planId, expectedRevision, choice, writable, changed }: { planId: string; expectedRevision: string; choice: Choice; writable: boolean; changed(): Promise<unknown> }) {
  const write = usePlanSubmission("confirm:" + planId);
  return (
    <>
      <Button
        disabled={!writable || write.busy}
        onClick={async () => {
          const r = await write.submit("mail.drafts.reconfirmSchedule", { planId, expectedRevision, draftId: choice.draftId, confirmedRevision: choice.revision });
          if (r) await changed();
        }}
      >
        {write.original ? "核对原确认" : "确认此版本用于原计划"}
      </Button>
      {write.message && <p role="alert">{write.message}</p>}
    </>
  );
}
