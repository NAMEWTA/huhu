import type { HcObservationOption } from "@huhu/contracts";
import { Button, Dialog } from "@huhu/ui";
import { CapabilityError, useCapability, useEngine, type ModuleProps } from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";
import type { ObservationConfiguration } from "../engine/observations.js";
import { planIntentId } from "./PlanScheduleControls.js";
import { uncertainPlanWrite } from "./plan-write.js";
import { useDraftDismissal } from "./use-draft-dismissal.js";

type Target = ObservationConfiguration["target"];
const targetKey = (target: Target) => ("machineId" in target ? JSON.stringify([target.kind, target.id, target.machineId, target.coreId, "processGeneration" in target ? target.processGeneration : null]) : target.id);
type Condition = { kind: "change" } | { kind: "threshold"; status: string; seconds: number };
type Observation = {
  title: string;
  target: Target;
  everySeconds: number;
  condition: Condition;
  repeat: boolean;
  stopAtTerminal: boolean;
  effect: string;
  intentId: string;
};

export function ObservationEditor({
  onClose,
  onSaved,
  initial,
  targetKind,
  registerLeaveGuard,
}: {
  onClose(): void;
  onSaved(): Promise<unknown>;
  initial?: ObservationConfiguration;
  targetKind?: Target["kind"];
  registerLeaveGuard?: ModuleProps["registerLeaveGuard"];
}) {
  const engine = useEngine();
  const id = useId();
  const [original] = useState(initial);
  const [kind, setKind] = useState<Target["kind"]>(original?.target.kind ?? targetKind ?? "task");
  const [threshold, setThreshold] = useState(original?.condition.kind === "threshold");
  const [unit, setUnit] = useState(original && original.everySeconds % 60 !== 0 ? "seconds" : "minutes");
  const initialInterval = original ? original.everySeconds / (original.everySeconds % 60 === 0 ? 60 : 1) : 1;
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Observation | null>(null);
  const [current, setCurrent] = useState<ObservationConfiguration | null>(null);
  const [revision, setRevision] = useState(original?.revision);
  const submitted = useRef(false);
  const { dismiss, confirmation } = useDraftDismissal({ dirty, locked: busy || pending !== null, saving: busy, close: onClose, registerLeaveGuard });
  const tasks = useCapability<{ id: string; title: string }[]>("tasks.list", {}, { enabled: kind === "task" });
  const agents = useCapability<{ id: string; name: string }[]>("homecli.sessions.list", {}, { enabled: kind === "homecli-session" });
  const hc = useCapability<HcObservationOption[]>("homecli.sessions.observationTargets", {}, { enabled: kind === "hc-machine" || kind === "hc-session" });
  const targets: { target: Target; title: string }[] =
    kind === "task"
      ? (tasks.data ?? []).map(({ id, title }) => ({ target: { kind, id }, title }))
      : kind === "homecli-session"
        ? (agents.data ?? []).map(({ id, name }) => ({ target: { kind, id }, title: name }))
        : (hc.data ?? []).filter(({ target }) => target.kind === kind);
  const targetOf = (key: string) => targets.find(({ target }) => targetKey(target) === key)?.target ?? (original && targetKey(original.target) === key ? original.target : undefined);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted.current || current) return;
    submitted.current = true;
    const data = new FormData(event.currentTarget);
    const target = pending?.target ?? targetOf(String(data.get("target")));
    if (!target) {
      submitted.current = false;
      setError("请选择观察对象。");
      return;
    }
    const input: Observation = pending ?? {
      title: String(data.get("title")),
      target,
      everySeconds: Number(data.get("interval")) * (data.get("unit") === "minutes" ? 60 : 1),
      condition: threshold ? { kind: "threshold", status: String(data.get("status")), seconds: Number(data.get("duration")) } : { kind: "change" },
      repeat: data.get("repeat") === "on",
      stopAtTerminal: data.get("stop") === "on",
      effect: String(data.get("effect")),
      intentId: planIntentId(),
    };
    setBusy(true);
    setPending(input);
    setError("");
    try {
      await engine.call(
        original ? "automations.plans.updateObservation" : "automations.plans.createObservation",
        { ...input, ...(original ? { planId: original.planId, expectedRevision: revision } : { startPaused: true }) },
        { write: true, intentKey: input.intentId, idempotencyKey: input.intentId },
      );
      await onSaved();
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "暂时无法确认状态观察是否已保存。");
      if (!uncertainPlanWrite(failure)) setPending(null);
      if (original && failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT") {
        try {
          setCurrent(await engine.call<ObservationConfiguration | null>("automations.plans.readObservation", { planId: original.planId }));
        } catch {
          setError("观察计划已更新，暂时无法读取当前配置。");
        }
      }
    } finally {
      submitted.current = false;
      setBusy(false);
    }
  }

  const originalTarget = original?.target.kind === kind ? targetKey(original.target) : "";
  const initialThreshold = original?.condition.kind === "threshold" ? original.condition : undefined;
  return (
    <Dialog
      open
      title={original ? "编辑状态观察" : "新建状态观察"}
      onClose={dismiss}
      dismissOnBackdrop
      busy={busy}
      error={error}
      actions={
        <Button type="submit" form={id} disabled={busy || Boolean(current) || (!pending && !targets?.length && !originalTarget)} variant="primary">
          {pending ? "核对原观察" : "保存观察"}
        </Button>
      }
    >
      <form id={id} onChange={() => setDirty(true)} onSubmit={(event) => void save(event)}>
        <fieldset disabled={busy || pending !== null}>
          <label>
            计划名称 <input name="title" defaultValue={original?.title} required maxLength={200} />
          </label>
          <label>
            观察类型{" "}
            <select value={kind} onChange={(event) => setKind(event.target.value as Target["kind"])}>
              <option value="task">任务</option>
              <option value="homecli-session">本机 Agent 会话</option>
              <option value="hc-machine">HC 机器</option>
              <option value="hc-session">HC 远端会话</option>
            </select>
          </label>
          <label>
            观察对象{" "}
            <select key={kind} name="target" required defaultValue={originalTarget}>
              <option value="" disabled>
                选择对象
              </option>
              {originalTarget && !targets.some(({ target }) => targetKey(target) === originalTarget) ? <option value={originalTarget}>原对象暂不可用</option> : null}
              {targets.map(({ target, title }) => (
                <option key={targetKey(target)} value={targetKey(target)}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          {(kind === "hc-machine" || kind === "hc-session") && hc.isSuccess && targets.length === 0 ? <p role="status">当前没有可观察的 HC 对象。</p> : null}
          <label>
            检查间隔 <input name="interval" type="number" min={1} max={unit === "minutes" ? 1440 : 86400} defaultValue={initialInterval} required />
          </label>
          <label>
            间隔单位{" "}
            <select name="unit" value={unit} onChange={(event) => setUnit(event.target.value)}>
              <option value="minutes">分钟</option>
              <option value="seconds">秒</option>
            </select>
          </label>
          <label>
            触发条件{" "}
            <select value={threshold ? "threshold" : "change"} onChange={(event) => setThreshold(event.target.value === "threshold")}>
              <option value="change">{kind === "task" ? "完成状态变化" : "状态变化"}</option>
              <option value="threshold">状态持续超过约定时间</option>
            </select>
          </label>
          {threshold ? (
            <>
              <label>
                状态{" "}
                <select key={kind} name="status" defaultValue={original?.target.kind === kind ? (initialThreshold?.status ?? "waiting_input") : "waiting_input"}>
                  {kind === "task" ? <option value="open">未完成</option> : <option value="not_started">未开始</option>}
                  <option value="running">运行中</option>
                  <option value="waiting_input">等待输入</option>
                  <option value="completed">已完成</option>
                  {kind === "task" ? <option value="succeeded">Agent 已返回</option> : null}
                  <option value="failed">失败</option>
                </select>
              </label>
              <label>
                持续秒数 <input name="duration" type="number" min={1} max={86400} defaultValue={initialThreshold?.seconds ?? 60} required />
              </label>
            </>
          ) : null}
          <label>
            递送方式{" "}
            <select key={kind} name="effect" defaultValue={kind !== "task" && original?.effect === "comment" ? "notification" : (original?.effect ?? "notification")}>
              <option value="notification">站内通知</option>
              <option value="task">新建任务</option>
              <option value="both">通知并新建任务</option>
              {kind === "task" ? <option value="comment">在原任务追加评论</option> : null}
            </select>
          </label>
          <label>
            <input type="checkbox" name="repeat" defaultChecked={original?.repeat} /> 条件持续满足时重复递送
          </label>
          <label>
            <input type="checkbox" name="stop" defaultChecked={original?.stopAtTerminal ?? true} /> 到达终态后停止观察
          </label>
        </fieldset>
      </form>
      {current ? (
        <section aria-label="当前观察配置">
          <p>
            当前观察「{current.title}」每 {current.everySeconds} 秒检查对象 {current.target.id}。
          </p>
          <Button
            onClick={() => {
              setRevision(current.revision);
              setCurrent(null);
              setError("再次保存将使用当前版本提交此草稿。");
            }}
          >
            保留草稿并采用当前修订
          </Button>
        </section>
      ) : null}
      {confirmation}
    </Dialog>
  );
}
