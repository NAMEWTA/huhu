import { TASK_AUTOMATION_ACTIONS } from "@huhu/contracts";
import type {
  HcObservationOption,
  PluginStatus,
  PlanDetailSchema,
  PlanSchedule,
  PlanFieldView,
  PlanMutationResultSchema,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, Disclosure, Button, Dialog, Select } from "@huhu/ui";
import { CalendarDateField, ClockField, ScheduledInstantField } from "@huhu/ui/date-controls";
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { useDraftDismissal } from "./useDraftDismissal.js";
import type { ModuleProps } from "./contributions.js";
import { CapabilityError } from "./engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "./engine-client/react.js";
import { useWorkbenchTimeZone } from "./settings/WorkbenchTimeZone.js";
import { createPlanIntentId } from "./state/automation-navigation.js";
import "./automation-plan-fields.css";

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
      const result = await engine.call<Result>(request.capability, request.input, {
        write: true,
        idempotencyKey: request.input.intentId,
      });
      requests.delete(scope);
      if (result.outcome === "not-accepted") {
        const error = result.error;
        setMessage(
          error.kind === "field-validation"
            ? error.fields.map((field) => field.message).join("；")
            : mutationErrors[error.kind],
        );
      }
      if (result.outcome !== "not-accepted" || result.error.kind === "revision-conflict") {
        await cache.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey[0] === engine.vaultId &&
            (String(queryKey[1]).startsWith("automations.plans.") || queryKey[1] === "mail.sync.settings"),
        });
      }
      return result;
    } catch (error) {
      if (
        error instanceof CapabilityError &&
        (error.details?.["outcome"] === "not-accepted" ||
          ["INVALID_INPUT", "PERMISSION_DENIED", "READ_ONLY_VAULT", "CAPABILITY_NOT_EXPOSED"].includes(error.code))
      ) {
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

export function PlanFieldInput({
  field,
  value,
  change,
  disabled,
  error,
}: {
  field: PlanFieldView;
  value: unknown;
  change(value: unknown): void;
  disabled: boolean;
  error?: string;
}) {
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
    return (
      <ScheduledInstantField
        label={label}
        required={field.required}
        timeZone={zone}
        value={typeof value === "string" ? value : null}
        onChange={change}
        disabled={disabled || !zone}
        {...(error && { error })}
      />
    );
  if (field.kind === "date" || field.kind === "time") {
    const props = {
      label,
      showLabel: true,
      required: field.required,
      disabled,
      value: typeof value === "string" ? value : null,
      onChange: change,
      ...(error && { isInvalid: true, "aria-describedby": errorId }),
    };
    return (
      <>
        {field.kind === "date" ? (
          <CalendarDateField {...props} {...(zone && { timeZone: zone })} />
        ) : (
          <ClockField {...props} />
        )}
        {warning}
      </>
    );
  }
  if (field.kind === "enum")
    return (
      <label>
        <span id={labelId}>{label}</span>
        <Select
          {...errorAttributes}
          aria-labelledby={labelId}
          disabled={disabled}
          value={JSON.stringify(value) ?? ""}
          onChange={(e) => change(JSON.parse(e.currentTarget.value))}
        >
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
        <input
          {...errorAttributes}
          aria-labelledby={labelId}
          type="checkbox"
          disabled={disabled}
          checked={value === true}
          onChange={(e) => change(e.currentTarget.checked)}
        />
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
              <input
                type="checkbox"
                checked={days.includes(index)}
                onChange={(e) => change(e.currentTarget.checked ? [...days, index] : days.filter((n) => n !== index))}
              />
              周{day}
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
          onChange={(e) =>
            change({
              kind: typeof value === "object" && value && "kind" in value ? value.kind : field.selectorId,
              id: e.currentTarget.value,
            })
          }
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
        onChange={(e) =>
          change(
            field.kind === "number" && e.currentTarget.value !== ""
              ? e.currentTarget.valueAsNumber
              : e.currentTarget.value,
          )
        }
      />
      {warning}
    </label>
  );
}

export function focusPlanField(form: HTMLElement | null, path: string) {
  const field = [...(form?.querySelectorAll<HTMLElement>("[data-plan-field]") ?? [])].find(
    (element) => element.dataset.planField === path,
  );
  const control = field?.querySelector<HTMLElement>(
    '[data-segment][contenteditable="true"], input:not(:disabled, [type="hidden"], [tabindex="-1"]), select:not(:disabled), button:not(:disabled), textarea:not(:disabled)',
  );
  for (let container = control?.parentElement; container && container !== form; container = container.parentElement) {
    if (container instanceof HTMLDetailsElement) container.open = true;
  }
  control?.focus();
}

function displayPlanValue(field: PlanFieldView | undefined, value: unknown, zone?: string | null): string {
  const label = field?.choices?.find((choice) => Object.is(choice.value, value))?.label;
  if (label !== undefined) return label;
  if (value === undefined || value === null || value === "") return "未设置";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (field?.kind === "instant" && typeof value === "string")
    return formatVaultInstant(value, zone, { includeYear: true });
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    if (field?.kind === "weekdays")
      return (
        value
          .map((day) => ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][Number(day)] ?? "")
          .filter(Boolean)
          .join("、") || "未选择"
      );
    return value.map((item) => displayPlanValue(undefined, item, zone)).join("、") || "未设置";
  }
  if (typeof value === "object" && "title" in value && typeof value.title === "string") return value.title;
  return "已选对象";
}

export function useAutomationPlanTargetName(plan: AutomationPlanDetail | null | undefined) {
  const target = plan?.target ?? { kind: "", id: "" };
  const task = useCapability<{ title: string }>("tasks.read", { id: target.id }, { enabled: target.kind === "task" });
  const spaces = useCapability<{ id: string; name: string }[]>(
    "homecli.workspaces.local.list",
    {},
    { enabled: target.kind === "space" },
  );
  const drafts = useCapability<{ drafts: { draftId: string; subject: string }[] }>(
    "mail.drafts.automationChoices",
    {},
    { enabled: target.kind === "mail-draft" },
  );
  const sessions = useCapability<{ id: string; name: string }[]>(
    "homecli.sessions.list",
    {},
    { enabled: target.kind === "homecli-observation" && !target.id.startsWith("[") },
  );
  const observations = useCapability<HcObservationOption[]>(
    "homecli.sessions.observationTargets",
    {},
    { enabled: target.kind === "homecli-observation" && target.id.startsWith("[") },
  );
  const vault = useCapability<{ name: string }>("vault.info", {}, { enabled: target.kind === "vault" });
  const account = useCapability<{
    accounts: { accountId: string; definition: { settings: { label: string; email: string } } }[];
  }>("mail.accounts.list", {}, { enabled: target.kind === "mail-account" });
  const panels = useCapability<{ id: string; name: string }[]>(
    "ssh.monitor.panels.list",
    {},
    { enabled: target.kind === "ssh-monitor-panel" },
  );
  const forwards = useCapability<{ id: string; revision: string; name: string }[]>(
    "ssh.forwarding.rules.list",
    {},
    { enabled: target.kind === "ssh-forward-recovery" },
  );
  const recurring = target.kind === "ledger-recurring" ? recurringBook(target.id) : undefined;
  const entries = useCapability<{ rows: { rule: { planId: string; title: string } }[] }>(
    "ledger.recurring.list",
    { bookId: recurring },
    { enabled: !!recurring },
  );
  const label = plan?.action.selectors.find((selector) => selector.selectorId === plan.action.targetSelectorId)?.label;
  switch (target.kind) {
    case "knowledge-stage":
      return plan?.title || label || "知识处理";
    case "task":
      return task.data?.title || label || "关联任务";
    case "space":
      return spaces.data?.find(({ id }) => id === target.id)?.name || label || "工作区";
    case "mail-draft":
      return drafts.data?.drafts.find(({ draftId }) => draftId === target.id)?.subject || label || "邮件草稿";
    case "mail-account": {
      const settings = account.data?.accounts.find(({ accountId }) => accountId === target.id)?.definition.settings;
      return settings?.label || settings?.email || label || "邮箱账号";
    }
    case "ssh-monitor-panel":
      return panels.data?.find(({ id }) => id === target.id)?.name || label || "监控面板";
    case "ssh-forward-recovery":
      return (
        forwards.data?.find(({ id, revision }) => JSON.stringify([id, revision]) === target.id)?.name ||
        label ||
        "转发规则"
      );
    case "ledger-recurring":
      return entries.data?.rows.find(({ rule }) => rule.planId === plan?.planId)?.rule.title || label || "固定收支";
    case "homecli-observation": {
      if (!target.id.startsWith("["))
        return sessions.data?.find(({ id }) => id === target.id)?.name || label || "终端会话";
      return (
        observations.data?.find(
          ({ target: t }) =>
            JSON.stringify([
              t.kind,
              t.id,
              t.coreId,
              t.machineId,
              ...("processGeneration" in t ? [t.processGeneration] : []),
            ]) === target.id,
        )?.title ||
        label ||
        "终端会话"
      );
    }
    case "vault":
      return vault.data?.name || "当前资料库";
    default:
      return label || "来源模块指定的对象";
  }
}

const recurringTarget = z.tuple([z.string(), z.string()]);
function recurringBook(id: string) {
  try {
    return recurringTarget.safeParse(JSON.parse(id)).data?.[0];
  } catch {
    return undefined;
  }
}

export function AutomationPlanFields({
  plan,
  targetName,
  sourceName,
  writable,
  reload,
  registerLeaveGuard,
  onSaved,
}: {
  registerLeaveGuard?: ModuleProps["registerLeaveGuard"];
  plan: AutomationPlanDetail;
  targetName?: string;
  sourceName?: string;
  writable: boolean;
  reload(): Promise<unknown>;
  onSaved?(): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const [draft, setDraft] = useState<{ revision: string; patch: Record<string, unknown> }>();
  const write = usePlanSubmission("update:" + plan.planId);
  const form = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const badField = Object.keys(fieldErrors)[0];
  useLayoutEffect(() => {
    if (badField && !write.busy) focusPlanField(form.current, badField);
  }, [badField, write.busy]);
  const { confirmation } = useDraftDismissal({
    dirty: !!draft,
    enabled: !!draft || !!write.original || write.busy,
    locked: write.busy || !!write.original,
    saving: write.busy,
    close: () => setDraft(undefined),
    registerLeaveGuard,
  });
  const conflict = draft && draft.revision !== plan.revision;
  const editable = writable && plan.policy.allowedOperations.includes("update");
  function valueOf(path: string) {
    if (draft && Object.hasOwn(draft.patch, path)) return draft.patch[path];
    return (
      plan.policy.fieldValues[path]?.safeValue ??
      plan.policy.fixedFields.find((field) => field.path === path)?.safeValue
    );
  }
  const kind = valueOf("trigger.kind");
  const frequency = valueOf("trigger.frequency");
  const reminder = plan.actionId === TASK_AUTOMATION_ACTIONS.reminder;
  const applies = (path: string) =>
    planFieldApplies(path, kind, frequency, Object.hasOwn(plan.policy.fieldValues, path));
  const fields = plan.policy.editableFields
    .filter((field) => applies(field.path) && (!reminder || field.path !== "trigger.weekdays"))
    .map((field) =>
      reminder && field.path === "trigger.frequency" && field.choices
        ? { ...field, choices: field.choices.filter(({ value }) => value === "daily" || value === "weekly") }
        : field,
    );
  return (
    <>
      {confirmation}
      {fields.length > 0 && (
        <form
          ref={form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editable || (!write.original && (!draft || conflict))) return;
            setFieldErrors({});
            const result = await write.submit("automations.plans.update", {
              planId: plan.planId,
              expectedRevision: draft?.revision,
              patch: draft && Object.fromEntries(Object.entries(draft.patch).filter(([path]) => applies(path))),
            });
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
                  const patch: Record<string, unknown> = { ...draft?.patch, [f.path]: value };
                  if (reminder) {
                    const day = f.path === "trigger.startOn" ? value : valueOf("trigger.startOn");
                    if (
                      (f.path === "trigger.frequency" ? value : frequency) === "weekly" &&
                      typeof day === "string" &&
                      day
                    )
                      patch["trigger.weekdays"] = [new Date(day).getUTCDay()];
                  }
                  setDraft({ revision: draft?.revision ?? plan.revision, patch });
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
                      <dd>当前值：{displayPlanValue(field, plan.policy.fieldValues[path]?.safeValue, zone)}</dd>
                      <dd>本次修改：{displayPlanValue(field, value, zone)}</dd>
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
      {plan.policy.fixedFields.length > 0 && (
        <FixedPlanFields plan={plan} targetName={targetName} sourceName={sourceName} />
      )}
      {write.message && <p role="alert">{write.message}</p>}
    </>
  );
}

const technicalId = z.uuid();
const fixedReasons: Record<string, string> = {
  来源由领域模块和创建入口绑定: "创建计划时已绑定来源模块。",
  目标在创建后固定: "创建计划时已选定目标。",
};

function FixedTargetName({ plan }: { plan: AutomationPlanDetail }) {
  return useAutomationPlanTargetName(plan);
}

function FixedSourceName({ plugin }: { plugin: string }) {
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  return plugin === "kernel" ? "专注" : (plugins.data?.find((item) => item.id === plugin)?.title ?? "来源模块");
}

function FixedPlanFields({
  plan,
  targetName,
  sourceName,
}: {
  plan: AutomationPlanDetail;
  targetName: string | undefined;
  sourceName: string | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const business: Record<string, [string, ReactNode]> = {
    source: ["来源模块", sourceName ?? <FixedSourceName plugin={plan.source.plugin} />],
    target: ["执行目标", targetName ?? <FixedTargetName plan={plan} />],
  };
  const fixed = plan.policy.fixedFields;
  const rows = fixed.flatMap(({ path, safeValue, reason }) => {
    const field = plan.action.fields.find((item) => item.path === path);
    const known = business[path];
    if (!known && !field) return [];
    if (!known && !path.startsWith("trigger.") && !path.startsWith("params.")) return [];
    const label = path === "params.draftId" ? "关联草稿" : (known?.[0] ?? field?.label ?? "模块字段");
    let value: ReactNode = displayPlanValue(field, safeValue, zone);
    if (safeValue != null) {
      if (known) value = known[1];
      else if (path === "params.draftId" && safeValue === plan.target.id) value = business["target"]![1];
      else if (path === "params.confirmedRevision") value = "已确认的版本";
      else if (path.endsWith("Id") || technicalId.safeParse(safeValue).success) value = "由来源模块绑定";
    }
    return [
      <div key={path}>
        <dt>{label}</dt>
        <dd>
          <span>{value}</span>
          <small>{fixedReasons[reason] ?? reason}</small>
        </dd>
      </div>,
    ];
  });
  if (!rows.length) return null;
  return (
    <Disclosure label="固定条件">
      <dl className="shell-fixed-plan-fields">{rows}</dl>
    </Disclosure>
  );
}

export function SourcePlanFields({
  planId,
  writable,
  changed,
}: {
  planId: string;
  writable: boolean;
  changed(): Promise<unknown>;
}) {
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
function SourceOperations({
  plan,
  writable,
  reload,
}: {
  plan: AutomationPlanDetail;
  writable: boolean;
  reload(): Promise<unknown>;
}) {
  const write = usePlanSubmission("source-operations:" + plan.planId);
  const [confirmation, setConfirmation] = useState<{ operation: keyof typeof sourceLabels; revision: string }>();
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <>
      {writable &&
        (Object.keys(sourceLabels) as (keyof typeof sourceLabels)[])
          .filter((op) => plan.policy.allowedOperations.includes(op))
          .map((operation) => (
            <Button
              key={operation}
              disabled={write.busy || !!write.original}
              onClick={() => setConfirmation({ operation, revision: plan.revision })}
            >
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
                  const r = await write.submit("automations.plans." + confirmation.operation, {
                    planId: plan.planId,
                    expectedRevision: confirmation.revision,
                  });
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
