import { Button } from "@huhu/ui/controls";
import { Dialog, Field } from "@huhu/ui";
import type { TaskDto } from "@huhu/contracts";
import {
  CapabilityError,
  createRequestId,
  host,
  useCapability,
  useEngine,
  type TaskDestination,
} from "@huhu/workbench";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { StopReceipt, TaskDispatchView } from "../engine/dispatch-store.js";
import type { TaskReplyView, TaskSupplementView } from "../engine/native-replies.js";
import type { TaskQuestionView } from "../engine/receipt-inbox.js";

type Reply = z.infer<typeof TaskReplyView>;
export type Question = z.infer<typeof TaskQuestionView> & { reply?: Reply };
type Supplement = z.infer<typeof TaskSupplementView>;

const inputState: Record<Reply["status"], string> = {
  pending: "已保存，等待发送",
  sending: "正在发送",
  unknown: "待核实，正在核对原输入",
  accepted: "已送达",
  expired: "原请求已失效",
  not_sent: "未发送",
  unsupported: "原会话不支持此操作",
};

const stopStates: Record<StopReceipt["status"], string> = {
  pending: "停止请求已受理",
  sending: "正在确认原轮停止",
  stopped: "本轮已停止",
  completed: "原轮已结束",
  not_sent: "停止请求未发送",
  unknown: "停止结果待核实",
  stale: "原轮的执行绑定已失效",
  unsupported: "原会话不支持停止本轮",
};

export function CancelQueuedRun({
  task,
  row,
  refresh,
}: {
  task: TaskDto;
  row: TaskDispatchView;
  refresh(): Promise<void>;
}) {
  const engine = useEngine();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (row.state !== "pending" && row.state !== "claimed") return null;
  async function cancel() {
    setError("");
    setBusy(true);
    try {
      await engine.call(
        "tasks.dispatch.cancel",
        { taskId: task.id, dispatchId: row.dispatchId },
        { write: true, idempotencyKey: row.dispatchId },
      );
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        loading={busy}
        disabled={busy || task.readOnly || row.cancelRequested || row.reason === "foreign_machine"}
        onClick={() => void cancel()}
      >
        取消排队
      </Button>
      {error ? <p role="alert">{error}</p> : null}
    </>
  );
}

export function TaskRunWaiting({
  session,
  taskId,
  runId,
}: {
  session: NonNullable<TaskDispatchView["session"]>;
  taskId: string;
  runId: string;
}) {
  const sessions = useCapability<
    { id: string; state: string; waiting?: { active: boolean; taskRun?: { taskId: string; runId: string } } }[]
  >("homecli.sessions.list", { spaceId: session.spaceId });
  const current = sessions.data?.find(({ id }) => id === session.id);
  const waiting = current?.waiting;
  const needsInput =
    current?.state === "running" &&
    waiting?.active &&
    waiting.taskRun?.taskId === taskId &&
    waiting.taskRun.runId === runId;
  return needsInput ? <div role="status">原会话需要你操作。</div> : null;
}

export function StopRun({
  task,
  row,
  canStop,
  refresh,
}: {
  task: TaskDto;
  row: TaskDispatchView;
  canStop: boolean;
  refresh(): Promise<void>;
}) {
  const engine = useEngine();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stopId, setStopId] = useState<string | null>(null);
  const [local, setLocal] = useState<StopReceipt | null>(null);
  const [error, setError] = useState("");
  const receipt = row.stop ?? local;
  const mayRequest = !!host() && !task.readOnly && (canStop || !!stopId) && !receipt;
  if (!mayRequest && !receipt) return null;

  async function submit() {
    const id = stopId ?? createRequestId();
    setStopId(id);
    setOpen(false);
    setError("");
    setBusy(true);
    try {
      const input = { taskId: task.id, dispatchId: row.dispatchId, runId: row.runId, stopId: id };
      setLocal(await engine.call<StopReceipt>("tasks.dispatch.stop", input, { write: true, idempotencyKey: id }));
      await refresh();
    } catch (failure) {
      if (failure instanceof CapabilityError && failure.code !== "INTERNAL" && failure.code !== "UNAUTHENTICATED")
        setError(failure.message);
      else setError("未收到停止确认，请核对原停止请求。");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {mayRequest ? (
        <Button variant="danger" loading={busy} onClick={() => (stopId ? void submit() : setOpen(true))}>
          {stopId ? "核对原停止请求" : "停止本轮"}
        </Button>
      ) : null}
      {receipt ? <p role="status">{stopStates[receipt.status]}</p> : null}
      {error && !receipt ? <p role="alert">{error}</p> : null}
      <Dialog
        open={open}
        title="停止本轮"
        onClose={() => setOpen(false)}
        actions={
          <>
            <Button autoFocus onClick={() => setOpen(false)}>
              返回
            </Button>
            <Button variant="danger" disabled={!mayRequest} onClick={() => void submit()}>
              确认停止本轮
            </Button>
          </>
        }
      >
        <p>向「{task.title}」的原会话发送停止请求。任务仍可继续处理。</p>
      </Dialog>
    </>
  );
}

export function RunQuestion({
  task,
  question,
  refresh,
  focusRequest,
}: {
  task: TaskDto;
  question: Question;
  refresh(): Promise<void>;
  focusRequest?: TaskDestination | undefined;
}) {
  const panel = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (focusRequest) panel.current?.focus();
  }, [focusRequest]);
  const engine = useEngine();
  const [answer, setAnswer] = useState("");
  const [intent, setIntent] = useState<{ replyId: string; answer: string } | null>(null);
  const [local, setLocal] = useState<Reply | null>(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const receipt = question.reply ?? local;
  const editable = !receipt && !task.readOnly && task.status !== "completed" && question.status === "awaiting";
  async function submit() {
    if (!answer.trim() || busy) return;
    setBusy(true);
    setFailure("");
    const request = intent ?? { replyId: createRequestId(), answer: answer.trim() };
    setIntent(request);
    try {
      const { runId, sessionId, requestId, requestVersion } = question;
      setLocal(
        await engine.call<Reply>(
          "tasks.reply",
          { taskId: task.id, runId, sessionId, requestId, requestVersion, ...request },
          { write: true, idempotencyKey: request.replyId },
        ),
      );
      await refresh();
    } catch (error) {
      if (error instanceof CapabilityError && error.code !== "INTERNAL" && error.code !== "UNAUTHENTICATED") {
        setIntent(null);
        setFailure(error.message);
      } else setFailure("未收到回答确认，请核对原请求。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      ref={panel}
      tabIndex={-1}
      data-testid="task-run-question"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p>{question.text}</p>
      {receipt ? <p role="status">{inputState[receipt.status]}</p> : null}
      {!receipt && question.status === "closed" ? <p>原请求已结束。</p> : null}
      {editable ? (
        <div className="hu-stack">
          {question.options.length ? (
            <fieldset>
              <legend>回答选项</legend>
              {question.options.map((choice, index) => (
                <label key={index}>
                  <input
                    type="radio"
                    name={question.requestId}
                    value={choice}
                    disabled={!!intent || busy}
                    checked={answer === choice}
                    onChange={() => setAnswer(choice)}
                  />
                  {choice}
                </label>
              ))}
            </fieldset>
          ) : null}
          <Field label="回答">
            <textarea
              aria-label="回答"
              rows={3}
              maxLength={20_000}
              disabled={!!intent || busy}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={!answer.trim() || busy} loading={busy}>
            {intent ? "核对原回答" : "发送回答"}
          </Button>
        </div>
      ) : null}
      {failure ? (
        <p role="alert" className="hu-field-error">
          {failure}
        </p>
      ) : null}
    </form>
  );
}

export function RunSupplement({
  task,
  row,
  refresh,
}: {
  task: TaskDto;
  row: TaskDispatchView;
  refresh(): Promise<void>;
}) {
  const engine = useEngine();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState<{ supplementId: string; text: string } | null>(null);
  const [receipt, setReceipt] = useState<Supplement | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    if (!receipt || !["pending", "sending", "unknown"].includes(receipt.status)) return;
    const { taskId, runId, sessionId, supplementId } = receipt;
    const abort = new AbortController();
    const timer = setInterval(() => {
      void engine
        .call<Supplement>("tasks.supplement.read", { taskId, runId, sessionId, supplementId }, { signal: abort.signal })
        .then(
          (next) => {
            if (!abort.signal.aborted) setReceipt(next);
          },
          () => undefined,
        );
    }, 1_500);
    return () => {
      abort.abort();
      clearInterval(timer);
    };
  }, [engine, receipt]);
  async function send() {
    if (!text.trim() || !row.session || busy) return;
    setFailure("");
    setBusy(true);
    const request = intent ?? { supplementId: createRequestId(), text: text.trim() };
    setIntent(request);
    try {
      setReceipt(
        await engine.call<Supplement>(
          "tasks.supplement",
          { taskId: task.id, runId: row.runId, sessionId: row.session.id, ...request },
          { write: true, idempotencyKey: request.supplementId },
        ),
      );
      setIntent(null);
      setText("");
      setOpen(false);
      await refresh();
    } catch (error) {
      if (error instanceof CapabilityError && error.code !== "INTERNAL" && error.code !== "UNAUTHENTICATED") {
        setIntent(null);
        setFailure(error.message);
      } else setFailure("未收到补充确认，请核对原请求。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>发送补充信息</Button>
      {receipt ? <p role="status">补充信息{inputState[receipt.status]}</p> : null}
      <Dialog
        open={open}
        title="发送补充信息"
        description="补充会先保存。会话忙时会等待原轮结束。"
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        error={failure}
        actions={
          <>
            <Button disabled={busy} onClick={() => setOpen(false)}>
              返回
            </Button>
            <Button variant="primary" loading={busy} disabled={!text.trim() || busy} onClick={() => void send()}>
              {intent ? "核对原补充" : "发送补充"}
            </Button>
          </>
        }
      >
        <Field label="补充内容">
          <textarea
            aria-label="补充内容"
            rows={4}
            maxLength={20_000}
            disabled={!!intent || busy}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      </Dialog>
    </>
  );
}
