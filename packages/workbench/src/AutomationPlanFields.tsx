import type { PlanDetailSchema, PlanSchedule, PlanFieldView, PlanMutationResultSchema } from "@huhu/contracts";
import { DialogPresence, Button, CalendarDateField, ClockField, Dialog, ScheduledInstantField, Select } from "@huhu/ui";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { z } from "zod";
import { useDraftDismissal } from "./useDraftDismissal.js";
import type { ModuleProps } from "./contributions.js";
import { CapabilityError } from "./engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "./engine-client/react.js";
import { useWorkbenchTimeZone } from "./settings/WorkbenchTimeZone.js";
import { createPlanIntentId } from "./state/automation-navigation.js";

export type AutomationPlanDetail = z.infer<typeof PlanDetailSchema>;
type Result = z.infer<typeof PlanMutationResultSchema>;
type Request = { capability: string; input: Record<string, unknown> & { intentId: string } };
type Engine = ReturnType<typeof useEngine>;
const pending = new WeakMap<Engine, Map<string, Request>>();

export function usePlanSubmission(scope: string) {
  const engine = useEngine();
  const cache = useQueryClient();
  const requests = pending.get(engine) ?? new Map<string, Request>();
  pending.set(engine, requests);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const original = requests.get(scope);
  async function submit(capability: string, input: Record<string, unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    const request = requests.get(scope) ?? { capability, input: { ...input, intentId: createPlanIntentId() } };
    requests.set(scope, request);
    try {
      const result = await engine.call<Result>(request.capability, request.input, { write: true, idempotencyKey: request.input.intentId });
      requests.delete(scope);
      if (result.outcome === "not-accepted") {
        const error = result.error;
        setMessage(error.kind === "field-validation" ? error.fields.map((field) => field.message).join("；") : mutationErrors[error.kind]);
      }
      if (result.outcome !== "not-accepted" || result.error.kind === "revision-conflict") {
        await cache.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && (String(queryKey[1]).startsWith("automations.plans.") || queryKey[1] === "mail.sync.settings") });
      }
      return result;
    } catch (error) {
      if (error instanceof CapabilityError && (error.details?.["outcome"] === "not-accepted" || ["INVALID_INPUT", "PERMISSION_DENIED", "READ_ONLY_VAULT", "CAPABILITY_NOT_EXPOSED"].includes(error.code))) {
        requests.delete(scope);
        setMessage(error.message);
      } else setMessage((error instanceof Error ? error.message : "无法确认结果") + "。可核对原请求。");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { submit, busy, message, original };
}
const mutationErrors = {
  "revision-conflict": "计划修订已变化，请重新读取并比较后再保存。",
  "intent-conflict": "请求与原意图不同。",
  forbidden: "当前身份没有操作权限。",
  "read-only": "当前资料库只读。",
  invalid: "请检查输入。",
  "not-found": "原计划已不存在。",
  unavailable: "计划来源暂不可用。",
};

const triggerKeys = {
  once: ["at"],
  interval: ["every", "unit"],
  calendar: ["frequency", "time", "startOn", "weekdays", "dayOfMonth"],
  cron: ["expression"],
} satisfies Record<PlanSchedule["kind"], string[]>;

export function planFieldApplies(path: string, kind: unknown, frequency: unknown, hasCurrentValue = false) {
  if (!path.startsWith("trigger.") || path === "trigger.kind") return true;
  // Restricted projections may expose an active field without its discriminator.
  if (kind == null) return hasCurrentValue;
  if (typeof kind !== "string" || !Object.hasOwn(triggerKeys, kind)) return false;
  const key = path.slice(8);
  if (!triggerKeys[kind as PlanSchedule["kind"]].includes(key)) return false;
  if (key === "weekdays") return frequency == null ? hasCurrentValue : frequency === "weekly";
  if (key === "dayOfMonth") return frequency == null ? hasCurrentValue : frequency === "monthly";
  return true;
}

export function PlanFieldInput({ field, value, change, disabled, error }: { field: PlanFieldView; value: unknown; change(value: unknown): void; disabled: boolean; error?: string }) {
  const { zone } = useWorkbenchTimeZone();
  const label = field.label;
  const labelId = useId();
  const errorId = labelId + "-error";
  const errorAttributes = error ? { "aria-invalid": true as const, "aria-describedby": errorId } : {};
  const warning = error ? (
    <span id={errorId} className="hu-field-error">
      {error}
    </span>
  ) : null;
  if (field.kind === "instant")
    return <ScheduledInstantField label={label} required={field.required} timeZone={zone} value={typeof value === "string" ? value : null} onChange={change} disabled={disabled || !zone} {...(error && { error })} />;
  if (field.kind === "date" || field.kind === "time") {
    const props = { label, showLabel: true, required: field.required, disabled, value: typeof value === "string" ? value : null, onChange: change, ...(error && { isInvalid: true, "aria-describedby": errorId }) };
    return (
      <>
        {field.kind === "date" ? <CalendarDateField {...props} {...(zone && { timeZone: zone })} /> : <ClockField {...props} />}
        {warning}
      </>
    );
  }
  if (field.kind === "enum")
    return (
      <label>
        <span id={labelId}>{label}</span>
        <Select {...errorAttributes} aria-labelledby={labelId} disabled={disabled} value={JSON.stringify(value) ?? ""} onChange={(e) => change(JSON.parse(e.currentTarget.value))}>
          <option value="" disabled>
            请选择
          </option>
          {field.choices?.map((c) => (
            <option key={JSON.stringify(c.value)} value={JSON.stringify(c.value)}>
              {c.label}
            </option>
          ))}
        </Select>
        {warning}
      </label>
    );
  if (field.kind === "boolean")
    return (
      <label>
        <input {...errorAttributes} aria-labelledby={labelId} type="checkbox" disabled={disabled} checked={value === true} onChange={(e) => change(e.currentTarget.checked)} />
        <span id={labelId}>{label}</span>
        {warning}
      </label>
    );
  if (field.kind === "weekdays")
    return (
      <fieldset {...errorAttributes} disabled={disabled}>
        <legend>{label}</legend>
        {["日", "一", "二", "三", "四", "五", "六"].map((day, index) => {
          const days: number[] = Array.isArray(value) ? value : [];
          return (
            <label key={day}>
              <input type="checkbox" checked={days.includes(index)} onChange={(e) => change(e.currentTarget.checked ? [...days, index] : days.filter((n) => n !== index))} />周{day}
            </label>
          );
        })}
        {warning}
      </fieldset>
    );
  if (field.kind === "object")
    return (
      <label>
        <span id={labelId}>{label}</span>
        <input
          {...errorAttributes}
          aria-labelledby={labelId}
          disabled={disabled}
          value={typeof value === "object" && value && "id" in value ? String(value.id) : ""}
          onChange={(e) => change({ kind: typeof value === "object" && value && "kind" in value ? value.kind : field.selectorId, id: e.currentTarget.value })}
        />
        {warning}
      </label>
    );
  return (
    <label>
      <span id={labelId}>{label}</span>
      <input
        {...errorAttributes}
        aria-labelledby={labelId}
        disabled={disabled}
        type={field.kind === "number" ? "number" : "text"}
        min={field.min}
        max={field.max}
        step={field.step}
        required={field.required}
        value={typeof value === "number" || typeof value === "string" ? value : ""}
        onChange={(e) => change(field.kind === "number" && e.currentTarget.value !== "" ? e.currentTarget.valueAsNumber : e.currentTarget.value)}
      />
      {warning}
    </label>
  );
}

export function focusPlanField(form: HTMLElement | null, path: string) {
  const field = [...(form?.querySelectorAll<HTMLElement>("[data-plan-field]") ?? [])].find((element) => element.dataset.planField === path);
  const control = field?.querySelector<HTMLElement>('[data-segment][contenteditable="true"], input:not(:disabled, [type="hidden"], [tabindex="-1"]), select:not(:disabled), button:not(:disabled), textarea:not(:disabled)');
  for (let container = control?.parentElement; container && container !== form; container = container.parentElement) {
    if (container instanceof HTMLDetailsElement) container.open = true;
  }
  control?.focus();
}

function displayPlanValue(field: PlanFieldView | undefined, value: unknown): string {
  const label = field?.choices?.find((choice) => Object.is(choice.value, value))?.label;
  if (label !== undefined) return label;
  if (value === undefined || value === null || value === "") return "未设置";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    if (field?.kind === "weekdays")
      return (
        value
          .map((day) => ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][Number(day)] ?? "")
          .filter(Boolean)
          .join("、") || "未选择"
      );
    return value.map((item) => displayPlanValue(undefined, item)).join("、") || "未设置";
  }
  if (typeof value === "object" && "title" in value && typeof value.title === "string") return value.title;
  return "已选对象";
}

export function AutomationPlanFields({
  plan,
  writable,
  reload,
  registerLeaveGuard,
  onSaved,
}: {
  registerLeaveGuard?: ModuleProps["registerLeaveGuard"];
  plan: AutomationPlanDetail;
  writable: boolean;
  reload(): Promise<unknown>;
  onSaved?(): void;
}) {
  const [draft, setDraft] = useState<{ revision: string; patch: Record<string, unknown> }>();
  const write = usePlanSubmission("update:" + plan.planId);
  const form = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const badField = Object.keys(fieldErrors)[0];
  useLayoutEffect(() => {
    if (badField && !write.busy) focusPlanField(form.current, badField);
  }, [badField, write.busy]);
  const { confirmation } = useDraftDismissal({ dirty: !!draft, enabled: !!draft || !!write.original || write.busy, locked: write.busy || !!write.original, saving: write.busy, close: () => setDraft(undefined), registerLeaveGuard });
  const conflict = draft && draft.revision !== plan.revision;
  const editable = writable && plan.policy.allowedOperations.includes("update");
  function valueOf(path: string) {
    if (draft && Object.hasOwn(draft.patch, path)) return draft.patch[path];
    return plan.policy.fieldValues[path]?.safeValue ?? plan.policy.fixedFields.find((field) => field.path === path)?.safeValue;
  }
  const kind = valueOf("trigger.kind");
  const frequency = valueOf("trigger.frequency");
  const applies = (path: string) => planFieldApplies(path, kind, frequency, Object.hasOwn(plan.policy.fieldValues, path));
  const fields = plan.policy.editableFields.filter((field) => applies(field.path));
  return (
    <>
      {confirmation}
      {plan.policy.fixedFields.length > 0 && (
        <section>
          <h3>由模块固定</h3>
          <dl>
            {plan.policy.fixedFields.map((f) => (
              <div key={f.path}>
                <dt>{plan.action.fields.find((v) => v.path === f.path)?.label ?? f.path}</dt>
                <dd>
                  {displayPlanValue(
                    plan.action.fields.find((field) => field.path === f.path),
                    f.safeValue,
                  )}{" "}
                  · {f.reason}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {fields.length > 0 && (
        <form
          ref={form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editable || (!write.original && (!draft || conflict))) return;
            setFieldErrors({});
            const result = await write.submit("automations.plans.update", { planId: plan.planId, expectedRevision: draft?.revision, patch: draft && Object.fromEntries(Object.entries(draft.patch).filter(([path]) => applies(path))) });
            if (result?.outcome === "completed") {
              setDraft(undefined);
              onSaved?.();
            }
            if (result?.outcome === "not-accepted" && result.error.kind === "field-validation") {
              setFieldErrors(Object.fromEntries(result.error.fields.map(({ path, message }) => [path, message])));
            }
            if (result) await reload();
          }}
        >
          <h3>可以调整</h3>
          {fields.map((f) => (
            <div key={f.path} data-plan-field={f.path}>
              <PlanFieldInput
                field={f}
                disabled={!editable || write.busy || !!write.original}
                value={valueOf(f.path)}
                {...(fieldErrors[f.path] && { error: fieldErrors[f.path] })}
                change={(value) => {
                  setFieldErrors({});
                  setDraft({ revision: draft?.revision ?? plan.revision, patch: { ...draft?.patch, [f.path]: value } });
                }}
              />
            </div>
          ))}
          {editable && (
            <Button type="submit" disabled={write.busy || (!write.original && (!draft || !!conflict))}>
              {write.original ? "核对原修改" : "保存调整"}
            </Button>
          )}
          {conflict && (
            <div role="status">
              <p>计划已被其他操作更新。请比较当前值和本次修改。</p>
              <dl>
                {Object.entries(draft.patch).map(([path, value]) => {
                  const field = plan.action.fields.find((candidate) => candidate.path === path);
                  return (
                    <div key={path}>
                      <dt>{field?.label ?? "计划字段"}</dt>
                      <dd>当前值：{displayPlanValue(field, plan.policy.fieldValues[path]?.safeValue)}</dd>
                      <dd>本次修改：{displayPlanValue(field, value)}</dd>
                    </div>
                  );
                })}
              </dl>
              <Button onClick={() => setDraft({ ...draft, revision: plan.revision })}>按当前修订继续编辑</Button>
              <Button onClick={() => setDraft(undefined)}>采用当前值</Button>
            </div>
          )}
        </form>
      )}
      {write.message && <p role="alert">{write.message}</p>}
    </>
  );
}

export function SourcePlanFields({ planId, writable, changed }: { planId: string; writable: boolean; changed(): Promise<unknown> }) {
  const detail = useCapability<AutomationPlanDetail | null>("automations.plans.read", { planId });
  if (detail.error)
    return (
      <p role="alert">
        {detail.error.message} <Button onClick={() => void detail.refetch()}>重新读取</Button>
      </p>
    );
  if (!detail.data) return <p role="status">{detail.isPending ? "正在读取计划…" : "原计划已移除或不可访问。"}</p>;
  async function reload() {
    await detail.refetch();
    await changed();
  }
  return (
    <>
      <AutomationPlanFields key={planId} plan={detail.data} writable={writable} reload={reload} />
      <SourceOperations key={"operations:" + planId} plan={detail.data} writable={writable} reload={reload} />
    </>
  );
}

const sourceLabels = { pause: "暂停计划", resume: "启用计划", delete: "删除计划" } as const;
function SourceOperations({ plan, writable, reload }: { plan: AutomationPlanDetail; writable: boolean; reload(): Promise<unknown> }) {
  const write = usePlanSubmission("source-operations:" + plan.planId);
  const [confirmation, setConfirmation] = useState<{ operation: keyof typeof sourceLabels; revision: string }>();
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <>
      {writable &&
        (Object.keys(sourceLabels) as (keyof typeof sourceLabels)[])
          .filter((op) => plan.policy.allowedOperations.includes(op))
          .map((operation) => (
            <Button key={operation} disabled={write.busy || !!write.original} onClick={() => setConfirmation({ operation, revision: plan.revision })}>
              {sourceLabels[operation]}
            </Button>
          ))}
      <DialogPresence>
        {(presentation) =>
          confirmation && (
            <Dialog
              {...presentation}
              title={sourceLabels[confirmation.operation]}
              initialFocusRef={cancel}
              busy={write.busy}
              onClose={() => {
                if (!write.busy) setConfirmation(undefined);
              }}
            >
              <p>
                {sourceLabels[confirmation.operation]}「{plan.title}」
              </p>
              <Button ref={cancel} disabled={write.busy} onClick={() => setConfirmation(undefined)}>
                取消
              </Button>
              <Button
                disabled={!writable || write.busy}
                onClick={async () => {
                  const r = await write.submit("automations.plans." + confirmation.operation, { planId: plan.planId, expectedRevision: confirmation.revision });
                  if (r) {
                    setConfirmation(undefined);
                    await reload();
                  }
                }}
              >
                {write.original ? "核对原请求" : "确认" + sourceLabels[confirmation.operation]}
              </Button>
            </Dialog>
          )
        }
      </DialogPresence>
      {writable && write.original && !confirmation && (
        <Button
          disabled={write.busy}
          onClick={async () => {
            if (await write.submit(write.original!.capability, write.original!.input)) await reload();
          }}
        >
          核对原请求
        </Button>
      )}
      {write.message && <p role="alert">{write.message}</p>}
    </>
  );
}
