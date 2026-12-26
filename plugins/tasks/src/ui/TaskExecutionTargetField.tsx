import type { TaskHistorySelection } from "@huhu/contracts";
import { agentById, dispatchTargetReason } from "@huhu/plugin-homecli/shared";
import { Select } from "@huhu/ui";
import type { TaskDraft } from "../shared/draft.js";
import { type useExecutionTargets, waitingTarget } from "./execution-targets.js";

function historyOption(nativeId: string, selection: TaskHistorySelection | undefined): string {
  return JSON.stringify([
    "resume",
    nativeId,
    selection?.historyId,
    selection?.historyRevision,
    selection?.machineId,
    selection?.spaceId,
    selection?.spaceRevision,
  ]);
}

export function TaskExecutionTargetField({
  field,
  query,
  target,
  error,
  onChange,
}: {
  field: string;
  query: ReturnType<typeof useExecutionTargets>;
  target: TaskDraft["target"];
  error: string | null;
  onChange(target: TaskDraft["target"], provider?: string): void;
}) {
  const entries = (query.data ?? []).flatMap((entry) => {
    if (entry.mode === "existing" && entry.sessionId)
      return [{ ...entry, value: `session:${entry.sessionId}`, label: entry.sessionId }];
    if (entry.mode === "resume" && entry.nativeSessionId && entry.history)
      return [
        {
          ...entry,
          value: historyOption(entry.nativeSessionId, entry.history),
          label: `${entry.historyTitle ?? "原生历史"} · ${entry.nativeSessionId.slice(0, 8)}`,
        },
      ];
    return [];
  });
  const picked = target?.mode === "existing" ? target.sessionId : null;
  const savedHistory = target?.mode === "resume";
  const value = picked
    ? `session:${picked}`
    : savedHistory
      ? historyOption(target.nativeSessionId, target.history)
      : "new";
  const missing = value !== "new" && !entries.some((entry) => entry.value === value);
  const message = error ?? query.issue;
  const renderOption = ({ value, label, provider, available, reason }: (typeof entries)[number]) => {
    const waiting = waitingTarget(reason);
    return (
      <option key={value} value={value} disabled={!available && !waiting}>
        {agentById(provider)?.displayName ?? provider} · {label} · {available ? "可用" : dispatchTargetReason(reason)}
      </option>
    );
  };
  const live = entries.filter((entry) => entry.mode === "existing");
  const history = entries.filter((entry) => entry.mode === "resume");
  const unsupported = (query.data ?? []).filter((entry) => entry.mode === "resume" && !entry.history);
  return (
    <div className="hu-field">
      <label className="hu-field-label" htmlFor={field}>
        会话目标
      </label>
      <Select
        id={field}
        name="executionTarget"
        value={value}
        aria-invalid={message ? true : undefined}
        aria-describedby={
          [query.error && `${field}-hint`, message && `${field}-error`].filter(Boolean).join(" ") || undefined
        }
        onChange={(e) => {
          const next = e.target.value;
          if (next === "new") return onChange({ mode: "new" });
          const selected = entries.find((entry) => entry.value === next);
          if (selected?.mode === "existing" && selected.sessionId)
            onChange({ mode: "existing", sessionId: selected.sessionId }, selected.provider);
          if (selected?.mode === "resume" && selected.nativeSessionId && selected.history)
            onChange(
              { mode: "resume", nativeSessionId: selected.nativeSessionId, history: selected.history },
              selected.provider,
            );
        }}
      >
        <option value="new" disabled={!query.newTargets.some((row) => row.available)}>
          新建会话
          {query.selected?.mode === "new"
            ? query.selected.available
              ? " · 可用"
              : " · " + dispatchTargetReason(query.selected.reason)
            : ""}
        </option>
        {missing ? (
          <option value={value} disabled>
            {savedHistory ? `原生历史 · ${target.nativeSessionId.slice(0, 8)}` : "原会话"} · 当前不可用
          </option>
        ) : null}
        <optgroup label="现有会话">
          {live.length ? (
            live.map(renderOption)
          ) : (
            <option value="no-session" disabled>
              没有可用的现有会话
            </option>
          )}
        </optgroup>
        {history.length > 0 || unsupported.length > 0 ? (
          <optgroup label="原生历史">
            {history.map(renderOption)}
            {unsupported.map(({ provider, reason }) => (
              <option key={provider} value={`history-unavailable:${provider}`} disabled>
                {agentById(provider)?.displayName ?? provider} · {dispatchTargetReason(reason)}
              </option>
            ))}
          </optgroup>
        ) : (
          <option value="no-history" disabled>
            暂无可恢复的原生历史
          </option>
        )}
      </Select>
      {message ? (
        <p id={`${field}-error`} className="hu-field-error">
          {message}
        </p>
      ) : null}
      {query.error ? (
        <p id={`${field}-hint`} role="status" className="tasks-hint">
          暂时无法读取工作区会话，重连后可再选择。
        </p>
      ) : null}
    </div>
  );
}
