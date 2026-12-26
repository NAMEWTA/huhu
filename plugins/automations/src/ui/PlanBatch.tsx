import type { AutomationPlanSummarySchema, PlanMutationResultSchema } from "@huhu/contracts";
import { Button, Dialog, useRetainedValue } from "@huhu/ui";
import { createPlanIntentId, useEngine, useQueryClient } from "@huhu/workbench";
import { type AutomationPlanDetail } from "@huhu/workbench/automation-plan-fields";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";

type Row = z.infer<typeof AutomationPlanSummarySchema>;
type Action = "pause" | "resume";
type Request = { rows: Row[]; action: Action };
const labels = { pause: "批量暂停", resume: "批量恢复" };
const intents = { pause: "paused", resume: "enabled" } as const;

export function PlanBatch({
  rows,
  clear,
  beforeLeave,
}: {
  rows: Row[];
  clear(): void;
  beforeLeave: (() => Promise<boolean>) | undefined;
}) {
  const engine = useEngine();
  const cache = useQueryClient();
  const [request, setRequest] = useState<Request | null>(null);
  const shown = useRetainedValue(request);
  const [results, setResults] = useState(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const running = useRef(false);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function prepare(action: Action) {
    if (!rows.length || (beforeLeave && !(await beforeLeave()))) return;
    setResults(new Map());
    setFinished(false);
    setRequest({ rows, action });
  }

  async function apply({ rows: selected, action }: Request) {
    if (running.current || finished) return;
    running.current = true;
    setBusy(true);
    try {
      // The public API is per plan. Keep the reviewed revision and never replay an uncertain write.
      for (const row of selected) {
        if (!alive.current) break;
        const { planId, revision } = row;
        const status = (text: string) => setResults((current) => new Map(current).set(planId, text));
        status("正在核对");
        let sent = false;
        try {
          const plan = await engine.call<AutomationPlanDetail | null>("automations.plans.read", { planId });
          if (!alive.current) break;
          if (!plan || plan.planId !== planId || plan.revision !== revision) {
            status("计划已变化或不可访问，未执行");
            continue;
          }
          if (plan.intent === intents[action] || !plan.policy.allowedOperations.includes(action)) {
            status("当前状态或权限不允许，未执行");
            continue;
          }
          const intentId = createPlanIntentId();
          sent = true;
          const result = await engine.call<z.infer<typeof PlanMutationResultSchema>>(
            "automations.plans." + action,
            { planId, expectedRevision: revision, intentId },
            { write: true, idempotencyKey: intentId },
          );
          if (
            result.outcome === "completed" &&
            result.plan.planId === planId &&
            result.plan.intent === intents[action]
          ) {
            status(action === "pause" ? "已暂停" : "已启用");
          } else if (result.outcome === "not-accepted") {
            status(result.error.kind === "revision-conflict" ? "计划已变化，未执行" : "未受理，请核对计划");
          } else {
            status("结果待核实");
            break;
          }
        } catch {
          status(sent ? "结果待核实" : "读取失败，未执行");
          break;
        }
      }
    } finally {
      try {
        await cache.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey[0] === engine.vaultId && String(queryKey[1]).startsWith("automations.plans."),
        });
      } finally {
        running.current = false;
        setBusy(false);
        setFinished(true);
      }
    }
  }

  function close() {
    if (running.current) return;
    setRequest(null);
    if (finished) clear();
  }

  return (
    <>
      <Button onClick={() => void prepare("pause")}>批量暂停</Button>
      <Button onClick={() => void prepare("resume")}>批量恢复</Button>
      <Button variant="ghost" onClick={clear}>
        取消选择
      </Button>
      {shown && (
        <Dialog
          open={!!request}
          title={labels[shown.action]}
          initialFocusRef={cancel}
          busy={busy}
          onClose={close}
          actions={
            <>
              <Button ref={cancel} disabled={busy} onClick={close}>
                {finished ? "完成" : "取消"}
              </Button>
              {!finished && (
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={!request}
                  onClick={() => request && void apply(request)}
                >
                  确认{labels[shown.action]}
                </Button>
              )}
            </>
          }
        >
          <p>本页选中 {shown.rows.length} 条计划。逐条核对权限和修订，已完成的操作会保留。</p>
          {shown.action === "resume" && <p>启用后按排期自动触发，仍受全局暂停限制。</p>}
          <ul className="automations-batch" aria-live="polite">
            {shown.rows.map((row) => (
              <li key={row.planId}>
                <strong>{row.title}</strong>
                <span>
                  {row.intent === "paused" ? "已设为暂停" : "已设为启用"} · {row.scheduleSummary}
                </span>
                <span>{results.get(row.planId) ?? (finished ? "未执行" : "等待确认")}</span>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
