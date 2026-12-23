import { Disclosure, Select, requestDialogClose } from "@huhu/ui";
import { EntryInput } from "@huhu/ui/controls";
import { scoreText } from "@huhu/workbench";
import { Search } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { AGY_EFFORTS, type AgentCatalogEntry, type AgentSettingsFile } from "../shared/index.js";
import type { LaunchOptions } from "./LaunchMenu.js";

export type LaunchDraft = Pick<LaunchOptions, "model" | "effort" | "fast" | "prompt"> & { argumentsText?: string };

interface PickerProps {
  entry: AgentCatalogEntry;
  query: string;
  onQuery(value: string): void;
  programs: AgentCatalogEntry[];
  settings: AgentSettingsFile;
  drafts: Record<string, LaunchDraft>;
  onChange(id: string, draft: LaunchDraft): void;
}

// Orca's launch picker keeps a draft per program. Huhu submits only the active program through its existing form.
export function LaunchConfiguration({ entry, settings, drafts, programs, query, onQuery, onChange }: PickerProps) {
  const draft = drafts[entry.id] ?? {};
  const user = settings.agents[entry.id];
  const models = entry.options.models ?? [];
  const list = useRef<HTMLDivElement>(null);
  const current = models.find(({ id }) => id === (draft.model || user?.model));
  const efforts: readonly string[] = entry.id === "agy" ? AGY_EFFORTS : (current?.efforts ?? []);
  const configuredEffort = user?.effort && efforts.includes(user.effort) ? user.effort : undefined;
  const selectedEffort = draft.effort && efforts.includes(draft.effort) ? draft.effort : "";
  const canFast = Boolean(entry.options.fast && current?.fast);
  const matches = (query.trim() ? programs : [entry])
    .flatMap((agent) =>
      (agent.options.models ?? []).map((model) => ({
        agent,
        model,
        score: Math.max(scoreText(query, model.label), scoreText(query, model.id), scoreText(query, agent.displayName)),
      })),
    )
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score);
  function update(edit: LaunchDraft) {
    onChange(entry.id, { ...draft, ...edit });
  }
  function selectModel({ agent, model }: (typeof matches)[number]) {
    const next = { ...drafts[agent.id], model: model.id };
    if (next.effort && !model.efforts.includes(next.effort)) delete next.effort;
    if (!model.fast) delete next.fast;
    onChange(agent.id, next);
  }
  function searchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === "Escape") {
      const dialog = event.currentTarget.closest<HTMLDialogElement>("dialog[open]");
      if (dialog) {
        event.preventDefault();
        requestDialogClose(dialog);
      }
    } else if (event.key === "Enter") {
      // A search miss must never fall through to the form's implicit launch.
      event.preventDefault();
      if (!event.repeat && matches[0]) selectModel(matches[0]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const rows = list.current?.querySelectorAll<HTMLInputElement>("input");
      rows?.[event.key === "ArrowDown" ? 0 : rows.length - 1]?.focus();
    }
  }

  return (
    <>
      {models.length > 0 && (
        <div className="homecli-model-picker">
          <input type="hidden" name="model" value={current?.id ?? ""} />
          <label className="homecli-launch-menu-search">
            <Search size={14} aria-hidden />
            <EntryInput
              type="search"
              aria-label="搜索模型"
              placeholder="搜索模型或程序…"
              data-testid="launch-menu-search"
              value={query}
              onChange={(event) => onQuery(event.target.value)}
              onKeyDown={searchKey}
            />
          </label>
          <div className="homecli-launch-models" ref={list} role="radiogroup" aria-label="模型">
            {matches.map((item) => (
              <label key={item.agent.id + "/" + item.model.id}>
                <input
                  type="radio"
                  name="model-option"
                  value={item.model.id}
                  checked={entry.id === item.agent.id && current?.id === item.model.id}
                  onChange={() => selectModel(item)}
                />
                <span>{item.model.label}</span>
                {item.agent.id !== entry.id && <small>{item.agent.displayName}</small>}
              </label>
            ))}
            {!matches.length && (
              <p className="homecli-launch-menu-hint" role="status">
                没有匹配的模型
              </p>
            )}
          </div>
        </div>
      )}
      {entry.options.model && !models.length && (
        <label className="homecli-launch-field">
          模型
          <input
            type="text"
            name="model"
            placeholder={user?.model || "使用默认模型"}
            maxLength={128}
            value={draft.model ?? ""}
            onChange={(event) => update({ model: event.target.value })}
          />
        </label>
      )}
      {efforts.length > 0 && (
        <div className="homecli-launch-tuning">
          <label className="homecli-launch-field">
            推理档位
            <Select name="effort" value={selectedEffort} onChange={(event) => update({ effort: event.target.value })}>
              <option value="">{configuredEffort ? `使用设置（${configuredEffort}）` : "使用设置"}</option>
              {efforts.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          </label>
          {canFast && (
            <label className="homecli-launch-fast">
              <input
                type="checkbox"
                name="fast"
                checked={draft.fast ?? user?.fast ?? false}
                onChange={(event) => update({ fast: event.target.checked })}
              />
              快速模式
            </label>
          )}
        </div>
      )}
      {entry.interactive.prompt !== "none" && (
        <label className="homecli-launch-field">
          附加提示词
          <textarea
            rows={2}
            name="prompt"
            maxLength={16_384}
            value={draft.prompt ?? ""}
            onChange={(event) => update({ prompt: event.target.value })}
          />
        </label>
      )}
      <Disclosure
        label="追加参数"
        {...(draft.argumentsText?.trim()
          ? {
              count: draft.argumentsText
                .trim()
                .split(/\n/u)
                .filter((arg) => arg.trim()).length,
            }
          : {})}
      >
        <label className="homecli-launch-field">
          每行一个参数
          <textarea
            rows={2}
            name="args"
            aria-label="追加参数（可选）"
            maxLength={32_768}
            value={draft.argumentsText ?? ""}
            onChange={(event) => update({ argumentsText: event.target.value })}
          />
        </label>
      </Disclosure>
    </>
  );
}
