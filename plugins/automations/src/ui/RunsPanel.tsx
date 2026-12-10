import { ContentButton } from "@huhu/ui/controls";
import type { RecentTaskRun, TaskDto } from "@huhu/contracts";
import { Badge, Banner, Button, DataTable, Dialog, EmptyState, SearchBox, useRetainedValue, type BadgeTone } from "@huhu/ui";
import { CapabilityError, requestOpenTask, useCapability, useEngine, useTaskAutomationViews, useWorkbenchTimeZone, WorkbenchTimeZoneStatus } from "@huhu/workbench";
import { ArrowUpRight, CircleAlert, Plus, RotateCcw, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { t } from "./i18n.js";
import { formatMoment } from "../shared/schedule-summary.js";

interface TerminalRunRow {
  id: string;
  state: string;
  title: string;
  startedAt: string | null;
}

interface TerminalRunDetail {
  id: string;
  body: string;
  title: string;
  live: boolean;
  data: { state: string; startedAt: string | null; finishedAt: string | null; exitCode?: number | null; sessionId?: string };
}

type Selection = { kind: "task"; id: string } | { kind: "terminal"; id: string };
type Navigate = ((module: string) => void) | undefined;

/** 运行时间一律按工作台全局时区显示；时区未取得前不退回浏览器时区。 */
const fmt = (v: string | null, zone: string | null): string => (v && zone ? formatMoment(v, zone) : "—");
const disabled = (error: Error | null) => error instanceof CapabilityError && error.code === "PLUGIN_DISABLED";

const runTone: Record<string, BadgeTone> = {
  succeeded: "success",
  completed: "success",
  failed: "danger",
  running: "warning",
  waiting_input: "warning",
};

export function RunsPanel({ active = true, onNavigate, onCreatePlan }: { active?: boolean; onNavigate?: Navigate; onCreatePlan?: () => void }) {
  const tasks = useCapability<RecentTaskRun[]>("tasks.dispatch.recent", {}, { enabled: active });
  const terminal = useCapability<TerminalRunRow[]>("automations.runs.list", {}, { enabled: active });
  const views = useTaskAutomationViews();
  const timeZone = useWorkbenchTimeZone();
  const [selection, setSelection] = useState<Selection | null>(null);
  const shown = useRetainedValue(selection);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const tasksDisabled = disabled(tasks.error);
  const runs = useMemo(() => {
    const taskRows = (tasks.error ? [] : (tasks.data ?? [])).map(({ dispatch, run, title }) => ({
      id: dispatch.runId,
      kind: "task" as const,
      title,
      state: run?.state ?? dispatch.state,
      label: views?.taskRunLabel(dispatch, run) ?? run?.state ?? dispatch.state,
      at: dispatch.acceptedAt,
    }));
    const terminalRows = (terminal.data ?? []).map(({ id, title, state, startedAt }) => ({
      id,
      kind: "terminal" as const,
      title,
      state,
      label: t.runs.state[state] ?? state,
      at: startedAt,
    }));
    return [...taskRows, ...terminalRows].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  }, [tasks.data, tasks.error, terminal.data, views]);
  const needle = query.trim().toLocaleLowerCase();
  const rows = needle ? runs.filter(({ title }) => title.toLocaleLowerCase().includes(needle)) : runs;
  const task = (tasks.error ? undefined : tasks.data)?.find(({ dispatch }) => shown?.kind === "task" && dispatch.runId === shown.id);
  const selected = runs.find(({ id, kind }) => id === shown?.id && kind === shown.kind);
  const taskError = tasksDisabled ? null : tasks.error;
  const terminalError = terminal.error;
  const failure = [taskError && `任务运行：${taskError.message}`, terminalError && `终端运行：${terminalError.message}`].filter(Boolean).join("；");
  const pending = tasks.isPending || terminal.isPending;
  const retry = (
    <Button
      icon={RotateCcw}
      variant="ghost"
      controlSize="compact"
      onClick={() => {
        if (taskError) void tasks.refetch();
        if (terminalError) void terminal.refetch();
      }}
    >
      重试
    </Button>
  );
  const empty =
    failure && !runs.length ? (
      <EmptyState icon={CircleAlert} title={`读取运行记录失败。${failure}`} action={retry} />
    ) : needle ? (
      <EmptyState
        title="没有匹配的运行记录。"
        action={
          <Button
            icon={X}
            variant="ghost"
            controlSize="compact"
            onClick={() => {
              setQuery("");
              searchRef.current?.focus({ preventScroll: true });
            }}
          >
            清除筛选
          </Button>
        }
      />
    ) : (
      <EmptyState
        title={t.runs.none}
        action={
          onCreatePlan && (
            <Button icon={Plus} variant="ghost" controlSize="compact" onClick={onCreatePlan}>
              新建计划
            </Button>
          )
        }
      />
    );
  return (
    <>
      {failure && runs.length ? (
        <Banner tone="danger" action={retry}>
          {failure}
        </Banner>
      ) : null}
      {tasksDisabled ? <p role="status">任务插件已停用，暂时无法查看任务运行。</p> : null}
      <WorkbenchTimeZoneStatus status={timeZone} />
      <div className="automations-table-toolbar" data-control-toolbar="">
        <SearchBox inputRef={searchRef} label="筛选运行记录" placeholder="筛选记录" value={query} onChange={setQuery} />
      </div>
      <DataTable
        label="运行记录"
        rows={rows}
        rowKey={({ kind, id }) => `${kind}:${id}`}
        rowTestId="run-row"
        onOpen={(row) => setSelection(row)}
        selectedKey={selection && `${selection.kind}:${selection.id}`}
        loading={pending && !failure && runs.length === 0}
        loadingLabel="正在读取运行记录…"
        empty={empty}
        columns={[
          {
            id: "title",
            header: "名称",
            width: 198,
            cell: (row) => (
              <ContentButton variant="link" aria-haspopup="dialog" onClick={() => setSelection(row)}>
                {row.title}
              </ContentButton>
            ),
          },
          { id: "time", header: "时间", width: 184, className: "automations-table-time", cell: (row) => <time dateTime={row.at ?? undefined}>{fmt(row.at, timeZone.zone)}</time> },
          { id: "state", header: "状态", width: 88, cell: (row) => <Badge tone={runTone[row.state] ?? "neutral"}>{row.label}</Badge> },
        ]}
        rowActionsWidth={96}
        rowActions={(row) => (
          <Button icon={ArrowUpRight} variant="ghost" controlSize="compact" aria-haspopup="dialog" aria-label={`查看 ${row.title}`} onClick={() => setSelection(row)}>
            查看
          </Button>
        )}
      />
      <Dialog open={selection !== null && active} title={selected?.title ?? t.runs.detail} wide testId="run-detail" onClose={() => setSelection(null)} onClosed={() => setSelection(null)}>
        {shown?.kind === "task" && task ? <ManagedRun key={shown.id} row={task} onNavigate={onNavigate} /> : null}
        {shown?.kind === "terminal" ? <TerminalRun key={shown.id} id={shown.id} onNavigate={onNavigate} /> : null}
        {shown?.kind === "task" && !task ? <p role="status">当前查询中没有这条运行记录。</p> : null}
      </Dialog>
    </>
  );
}

function ManagedRun({ row, onNavigate }: { row: RecentTaskRun; onNavigate: Navigate }) {
  const { dispatch, run } = row;
  const views = useTaskAutomationViews();
  const TaskRunDetails = views?.TaskRunDetails;
  const task = useCapability<TaskDto>("tasks.read", { id: dispatch.taskId });
  return (
    <section data-run-id={dispatch.runId}>
      <p role="status" data-testid="run-state">
        {views?.taskRunLabel(dispatch, run) ?? run?.state ?? dispatch.state}
      </p>
      {onNavigate ? (
        <Button
          onClick={() => {
            requestOpenTask(dispatch.taskId, { runId: dispatch.runId });
            onNavigate("tasks");
          }}
        >
          打开原任务
        </Button>
      ) : null}
      {task.error ? (
        <p role="alert" className="hu-field-error">
          {task.error.message}
        </p>
      ) : null}
      {task.isPending ? <p role="status">正在读取原任务…</p> : null}
      {task.data && !task.error && TaskRunDetails ? <TaskRunDetails task={task.data} taskRefreshing={task.isFetching} row={dispatch} run={run} showQueue onOpenAgent={onNavigate ? () => onNavigate("homecli") : undefined} /> : null}
    </section>
  );
}

export function TerminalRun({ id, onNavigate }: { id: string; onNavigate: Navigate }) {
  const detail = useCapability<TerminalRunDetail>("automations.runs.read", { runId: id });
  const engine = useEngine();
  const { zone } = useWorkbenchTimeZone();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const row = detail.data;
  async function cancel() {
    setBusy(true);
    setError("");
    try {
      await engine.call("automations.runs.cancel", { runId: id }, { write: true });
      await detail.refetch();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }
  if (!row)
    return detail.error ? (
      <div className="hu-stack">
        <p role="alert">{detail.error.message}</p>
        <Button onClick={() => void detail.refetch()}>重新读取终端输出</Button>
      </div>
    ) : (
      <p role="status">正在读取运行结果…</p>
    );
  const data = row.data;
  return (
    <>
      <dl>
        <dt>{t.runs.status}</dt>
        <dd data-testid="run-state">{t.runs.state[data.state] ?? data.state}</dd>
        <dt>{t.runs.started}</dt>
        <dd>{fmt(data.startedAt, zone)}</dd>
        <dt>{t.runs.finished}</dt>
        <dd>{fmt(data.finishedAt, zone)}</dd>
        {data.exitCode != null ? (
          <>
            <dt>{t.runs.exitCode}</dt>
            <dd>{data.exitCode}</dd>
          </>
        ) : null}
        {data.sessionId ? (
          <>
            <dt>{t.runs.terminal}</dt>
            <dd>
              {onNavigate ? (
                <Button data-testid="run-open-terminal" onClick={() => onNavigate("homecli")}>
                  {t.runs.openTerminal}
                </Button>
              ) : null}
              <details>
                <summary>会话标识</summary>
                <code>{data.sessionId}</code>
              </details>
            </dd>
          </>
        ) : null}
      </dl>
      <h3>{t.runs.result}</h3>
      <pre data-testid="run-body">{row.body.trim() || "—"}</pre>
      {row.live ? (
        <Button variant="danger" loading={busy} disabled={busy} onClick={() => void cancel()}>
          {t.runs.cancel}
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="hu-field-error">
          {error}
        </p>
      ) : null}
    </>
  );
}
