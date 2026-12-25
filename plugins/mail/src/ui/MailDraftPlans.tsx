import type { PlanListPageSchema } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { ScheduleSummary, ScheduledInstantField } from "@huhu/ui/date-controls";
import { Button } from "@huhu/ui/controls";
import {
  AutomationPlanLink,
  useCapability,
  useHasCapability,
  useWorkbenchTimeZone,
  type ModuleProps,
} from "@huhu/workbench";
import { PlanPreviewSave, SourcePlanFields, usePlanSubmission } from "@huhu/workbench/automation-plan-fields";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import type { z } from "zod";

type Choice = { draftId: string; revision: string; subject: string; sender: string; recipientSummary: string };
type DraftPlan = z.infer<typeof PlanListPageSchema>["plans"][number];

function SendSchedule({ plan, zone }: { plan: DraftPlan; zone: string | null }) {
  const states = { scheduled: "待发送", paused: "已暂停", blocked: "需处理", finished: "已结束", retired: "已删除" };
  const at = plan.nextAt && formatVaultInstant(plan.nextAt, zone, { includeYear: true });
  return <ScheduleSummary summary={at ? states[plan.state] + " · " + at : states[plan.state]} />;
}

export function MailDraftPlans({
  draftId,
  revision,
  writable,
  onNavigate,
}: {
  draftId: string;
  revision: string | null;
  writable: boolean;
  onNavigate: ModuleProps["onNavigate"];
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(1);
  const { zone } = useWorkbenchTimeZone();
  const canRead = useHasCapability("automations.plans.list");
  const canCreate = useHasCapability("automations.plans.createUser");
  const canConfirm = useHasCapability("mail.drafts.reconfirmSchedule");
  const plans = useCapability<z.infer<typeof PlanListPageSchema>>(
    "automations.plans.list",
    {
      limit: 100,
      sourcePlugin: "mail",
      actionId: "mail.draft.send",
      sourceObject: { kind: "mail-draft", id: draftId },
    },
    { enabled: canRead && !!revision },
  );
  const choice = useCapability<{ drafts: Choice[] }>(
    "mail.drafts.automationChoices",
    { draftId },
    { enabled: canRead && !!revision },
  );
  const selected = choice.data?.drafts.find((d) => d.revision === revision);

  const activePlans = canRead && revision ? plans.data?.plans.filter((plan) => plan.state !== "retired") : undefined;
  return (
    <section>
      <div className="hu-mail-row">
        <Button
          variant="ghost"
          icon={open ? ChevronDown : ChevronRight}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          定时发送
        </Button>
        {!open && activePlans?.length === 1 && <SendSchedule plan={activePlans[0]!} zone={zone} />}
        {!open && activePlans && activePlans.length > 1 && (
          <span className="hu-mail-help">{activePlans.length} 个计划</span>
        )}
      </div>
      <div id={panelId} hidden={!open}>
        {!canRead ? (
          <p>自动化计划不可用。</p>
        ) : !revision ? (
          <p>请先保存当前草稿，再确认发送版本。</p>
        ) : (
          <>
            {choice.error || plans.error ? <p role="alert">{(choice.error ?? plans.error)?.message}</p> : null}
            {selected ? (
              <p>
                已保存草稿 · 发件账户 {selected.sender} · 收件人 {selected.recipientSummary}
              </p>
            ) : (
              <p>
                请重新读取可发送的已保存版本。<Button onClick={() => void choice.refetch()}>重新读取</Button>
              </p>
            )}
            {activePlans?.map((p) => (
              <section key={p.planId} data-plan-id={p.planId}>
                <h4>{p.title}</h4>
                <SendSchedule plan={p} zone={zone} />
                <SourcePlanFields planId={p.planId} writable={writable} changed={plans.refetch} />
                {canConfirm && selected && (
                  <ConfirmDraft
                    planId={p.planId}
                    expectedRevision={p.revision}
                    choice={selected}
                    writable={writable}
                    changed={plans.refetch}
                  />
                )}
                <AutomationPlanLink planId={p.planId} onNavigate={onNavigate} />
              </section>
            ))}
            {canCreate && writable && selected && (
              <>
                <ScheduledInstantField label="发送时间" timeZone={zone} value={at} onChange={setAt} disabled={!zone} />
                <label>
                  有效发送窗口（分钟）
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={minutes}
                    onChange={(e) => setMinutes(Number(e.currentTarget.value))}
                  />
                </label>
                <PlanPreviewSave
                  scope={draftId}
                  writable={writable && !!zone}
                  draft={
                    zone && at && minutes >= 1 && minutes <= 1440
                      ? {
                          actionId: "mail.draft.send",
                          target: { kind: "mail-draft", id: draftId },
                          trigger: { kind: "once", at },
                          intent: "enabled",
                          params: { draftId, confirmedRevision: selected.revision, sendWindowMinutes: minutes },
                        }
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
      </div>
    </section>
  );
}

function ConfirmDraft({
  planId,
  expectedRevision,
  choice,
  writable,
  changed,
}: {
  planId: string;
  expectedRevision: string;
  choice: Choice;
  writable: boolean;
  changed(): Promise<unknown>;
}) {
  const write = usePlanSubmission("confirm:" + planId);
  return (
    <>
      <Button
        disabled={!writable || write.busy}
        onClick={async () => {
          const r = await write.submit("mail.drafts.reconfirmSchedule", {
            planId,
            expectedRevision,
            draftId: choice.draftId,
            confirmedRevision: choice.revision,
          });
          if (r) await changed();
        }}
      >
        {write.original ? "核对原确认" : "确认此版本用于原计划"}
      </Button>
      {write.message && <p role="alert">{write.message}</p>}
    </>
  );
}
