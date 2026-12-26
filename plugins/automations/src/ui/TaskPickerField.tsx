import { Button, Select } from "@huhu/ui";
import { useCapability, useEngine } from "@huhu/workbench";
import type { TaskChoice, TaskPickerPage } from "@huhu/contracts";
import { useEffect, useState } from "react";

const PAGE_SIZE = 25;
const eligible = (task: TaskChoice, reminderOnly: boolean) =>
  !reminderOnly || (!task.readOnly && task.status === "open");

export function useSelectedTask(id: string, enabled: boolean, reminderOnly: boolean) {
  const query = useCapability<TaskChoice>("tasks.read", { id }, { enabled: enabled && !!id });
  const task =
    !query.error && !query.isFetching && query.data?.id === id && eligible(query.data, reminderOnly)
      ? query.data
      : undefined;
  return { query, task };
}

interface TaskPickerProps {
  labelId: string;
  label: string;
  value: string;
  onChange(id: string): void;
  disabled: boolean;
  reminderOnly?: boolean;
  errorId?: string;
}

export function TaskPickerField(props: TaskPickerProps) {
  const { vaultId } = useEngine();
  return <TaskPickerBody key={vaultId} {...props} />;
}

/** Each input immediately changes its observer key, so the previous query
 * loses this subscriber (and its AbortSignal is consumed by useCapability).
 * A new bounded remote read is enabled only for the settled search. */
function TaskPickerBody({ labelId, label, value, onChange, disabled, reminderOnly = false, errorId }: TaskPickerProps) {
  const [search, setSearch] = useState("");
  const [settled, setSettled] = useState("");
  const [cursors, setCursors] = useState<string[]>([]);
  useEffect(() => {
    if (search === settled) return;
    const timer = setTimeout(() => setSettled(search), 250);
    return () => clearTimeout(timer);
  }, [search, settled]);
  const waiting = search !== settled;
  const page = useCapability<TaskPickerPage>(
    "tasks.picker",
    {
      query: search,
      limit: PAGE_SIZE,
      reminderOnly,
      ...(cursors.length > 0 && { cursor: cursors.at(-1) }),
    },
    { enabled: !waiting },
  );
  const selected = useSelectedTask(value, true, reminderOnly);
  const rows = waiting || page.error || page.isFetching ? [] : (page.data?.choices ?? []);
  const current = selected.task;
  const options = rows.filter((row) => row.id !== value || !selected.query.error);
  const selectedInPage = options.some((row) => row.id === value);
  const busy = waiting || page.isPending || page.isFetching;
  return (
    <div className="hu-field automations-task-picker">
      <Select
        disabled={disabled}
        aria-labelledby={labelId}
        aria-invalid={!!errorId}
        aria-describedby={errorId}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        <option value="">请选择任务</option>
        {value && !selectedInPage && (
          <option value={value} disabled={!current}>
            {current?.title ?? (selected.query.isPending ? "正在读取所选任务…" : "原任务不可用")}
          </option>
        )}
        {options.map((row) => (
          <option key={row.id} value={row.id}>
            {row.title}
          </option>
        ))}
      </Select>
      <div onChange={(event) => event.stopPropagation()}>
        <input
          type="search"
          aria-label={`搜索${label}标题`}
          placeholder="搜索任务标题"
          value={search}
          disabled={disabled}
          maxLength={256}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setCursors([]);
          }}
        />
      </div>
      {page.error && !waiting ? (
        <p role="alert">
          {page.error.message}{" "}
          <Button
            variant="ghost"
            disabled={disabled || busy}
            onClick={() => (cursors.length ? setCursors([]) : void page.refetch())}
          >
            {cursors.length ? "返回第一页" : "重新读取任务"}
          </Button>
        </p>
      ) : (
        <div data-control-toolbar>
          <span role="status">
            {busy ? "正在读取任务…" : rows.length ? `第 ${cursors.length + 1} 页 · ${rows.length} 项` : "暂无匹配任务"}
          </span>
          {(cursors.length > 0 || page.data?.nextCursor) && !waiting && (
            <>
              <Button
                variant="ghost"
                disabled={disabled || busy || cursors.length === 0}
                onClick={() => setCursors((current) => current.slice(0, -1))}
              >
                上一页任务
              </Button>
              <Button
                variant="ghost"
                disabled={disabled || busy || !page.data?.nextCursor}
                onClick={() => {
                  const next = page.data?.nextCursor;
                  if (next && !busy) setCursors((current) => [...current, next]);
                }}
              >
                下一页任务
              </Button>
            </>
          )}
        </div>
      )}
      {value && !selected.query.isPending && !selected.query.isFetching && !current && (
        <p role="status">原任务不可用，请重新选择。</p>
      )}
    </div>
  );
}
