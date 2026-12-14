import { EntryInput } from "@huhu/ui/controls";
import { type DialogPresentation, Button, DisclosureSummary, FormDialog, RadioChoice, Select, requestDialogClose } from "@huhu/ui";
import { host, scoreText, useCapability } from "@huhu/workbench";
import { BookOpen, Search } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { AGENT_CATALOG, AGY_EFFORTS, isEnabled, type AgentCatalogEntry, type AgentSettingsFile } from "../shared/index.js";
import { LaunchArgumentsSchema, LaunchDisplayNameSchema, type SplitDirection, type WorkspaceTarget } from "../shared/workspace-layout.js";
import type { Worktree } from "../engine/project-worktrees.js";
import type { AgentEnvironmentProfile, AgentEnvironmentSelection } from "../engine/launch-environment.js";
import { AgentIcon } from "./AgentIcon.js";
import { worktreeLabel } from "./WorkspaceWorktrees.js";

export interface LaunchOptions {
  model?: string;
  effort?: string;
  fast?: boolean;
  prompt?: string;
  args?: string[];
  name?: string;
  template?: string;
  environment?: AgentEnvironmentSelection;
}
export interface Detected {
  id: string;
  displayName: string;
  installed: boolean;
}
export type LaunchScope = { spaceId: string; spaceRevision: number };
export type LaunchDestination = { target: WorkspaceTarget; cwd?: string | undefined; checkoutRoot?: string | undefined };
export type LaunchFormSelection = LaunchDestination & { provider: string; options: LaunchOptions };

const directions = [
  ["right", "向右分栏"],
  ["down", "向下分栏"],
  ["left", "向左分栏"],
  ["up", "向上分栏"],
] as const;
const launchOrder: Record<string, number> = { codex: 0, claude: 1, pi: 2, agy: 3 };
const launchAgents = [...AGENT_CATALOG].sort((left, right) => (launchOrder[left.id] ?? Infinity) - (launchOrder[right.id] ?? Infinity));

export function LaunchMenu({
  presentation,
  trigger,
  machine,
  space,
  root,
  destination,
  split,
  worktrees,
  detected,
  remoteScope,
  settings,
  onLaunch,
  onOpenSettings,
  templates,
  templateError,
  preferredTemplate,
  onClose,
}: {
  trigger: HTMLElement | null;
  machine: string;
  space: string;
  root: string;
  destination: LaunchDestination;
  split?: Extract<WorkspaceTarget, { kind: "leaf" }> | null | undefined;
  worktrees?: readonly Worktree[] | undefined;
  detected?: Detected[] | undefined;
  remoteScope?: LaunchScope | undefined;
  settings: AgentSettingsFile;
  onLaunch(selection: LaunchFormSelection): void;
  onOpenSettings(): void;
  onClose(): void;
  templates?: { name: string; description: string; error?: string }[] | undefined;
  templateError?: string | undefined;
  preferredTemplate?: string | undefined;
} & { presentation?: DialogPresentation }) {
  const [chosenProvider, setProvider] = useState<string | null>(preferredTemplate ? "template" : null);
  const [template, setTemplate] = useState(preferredTemplate ?? "");
  const [environment, setEnvironment] = useState<AgentEnvironmentSelection>();
  const [explicitDirectory, setExplicitDirectory] = useState(false);
  const [directory, setDirectory] = useState(destination.checkoutRoot ?? root);
  const [position, setPosition] = useState(destination.target.kind === "leaf" ? (destination.target.direction ?? "empty") : "tab");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const submitted = useRef(false);
  const invoker = useRef(trigger);
  const [advanced, setAdvanced] = useState(Boolean(preferredTemplate));
  const checkout = worktrees?.find(({ root }) => root === directory);
  const target = position === "tab" ? { kind: "tab" as const } : position === "empty" ? destination.target : split && { ...split, direction: position as SplitDirection };
  const cwd = !remoteScope && target?.kind === "tab" && directory === root && !explicitDirectory ? destination.cwd : undefined;
  const selected = target && { target, ...(cwd && { cwd }), ...(directory !== root && { checkoutRoot: directory }) };
  const targetCli = useCapability<{ provider: string; path: string | null }[]>(
    "homecli.workspaces.cli",
    { ...remoteScope, ...(selected?.checkoutRoot && { checkoutRoot: selected.checkoutRoot }) },
    { enabled: !!remoteScope && checkout?.availability !== "missing" },
  );
  const installed = new Set(remoteScope ? targetCli.data?.filter(({ path }) => !!path).map(({ provider }) => provider) : detected?.filter(({ installed }) => installed).map(({ id }) => id));
  const recommended = settings.defaultAgent;
  const provider = chosenProvider ?? (recommended && installed.has(recommended) && isEnabled(settings, recommended) ? recommended : "shell");
  const orderedAgents = recommended ? [...launchAgents.filter(({ id }) => id === recommended), ...launchAgents.filter(({ id }) => id !== recommended)] : launchAgents;
  const canChooseEnvironment = Boolean(host()) && !remoteScope && provider !== "template";
  const environmentQuery = useCapability<{ profiles: Pick<AgentEnvironmentProfile, "id" | "revision" | "name" | "provider">[] }>("homecli.sessions.environments.list", {}, { enabled: canChooseEnvironment });
  const profiles = canChooseEnvironment ? (environmentQuery.data?.profiles ?? []) : [];
  const ordinaryProfiles = profiles.filter((profile) => profile.provider === provider);
  const entry = AGENT_CATALOG.find(({ id }) => id === provider);
  const unavailable = checkout?.availability === "missing" ? "所选工作树目录不可用" : remoteScope && targetCli.isError ? targetCli.error.message : undefined;
  const templateName = template || templates?.find((item) => !item.error)?.name || "";
  const available = provider === "shell" || (provider === "template" ? templates?.some(({ name, error }) => name === templateName && !error) : installed.has(provider) && !!entry && isEnabled(settings, entry.id));

  function chooseProgram(value: string) {
    setProvider(value);
    setEnvironment(undefined);
    setAdvanced(value !== "shell");
    setError(undefined);
  }

  function readSelection(element: HTMLFormElement, environment?: AgentEnvironmentSelection): LaunchFormSelection | undefined {
    if (!selected || !available || unavailable) return;
    if (environment && !ordinaryProfiles.some(({ id, revision }) => id === environment.id && revision === environment.revision)) {
      setEnvironment(undefined);
      setError("启动环境已变化，请重新选择。");
      return;
    }
    const form = new FormData(element);
    const rawName = String(form.get("name") ?? "").trim();
    const name = rawName ? LaunchDisplayNameSchema.safeParse(rawName) : undefined;
    const args = LaunchArgumentsSchema.safeParse(
      String(form.get("args") ?? "")
        .split(/\r?\n/u)
        .map((arg) => arg.trim())
        .filter(Boolean),
    );
    if ((name && !name.success) || !args.success) {
      setError(name && !name.success ? "会话名称不能包含控制字符。" : "追加参数最多 32 项，每项最多 1024 字符。");
      return;
    }
    const model = String(form.get("model") ?? "").trim();
    const effort = String(form.get("effort") ?? "");
    const prompt = String(form.get("prompt") ?? "").trim();
    return {
      ...selected,
      provider,
      options: {
        ...(name?.data && { name: name.data }),
        ...(provider === "template" && { template: templateName }),
        ...(environment && { environment }),
        ...(model && { model }),
        ...(effort && { effort }),
        ...(element.elements.namedItem("fast") && { fast: form.has("fast") }),
        ...(prompt && { prompt }),
        ...(args.data.length && { args: args.data }),
      },
    };
  }

  return (
    <FormDialog
      {...(presentation ?? { open: true })}
      compact

      title="新建会话"
      returnFocusRef={invoker}
      testId="launch-menu"
      error={error}
      busy={busy}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        if (submitted.current) return;
        const launch = readSelection(event.currentTarget, environment);
        if (!launch) return;
        submitted.current = true;
        setBusy(true);
        onLaunch(launch);
      }}
      actions={(form) => (
        <>
          <Button type="button" variant="ghost" controlSize="compact" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button type="submit" form={form} variant="primary" controlSize="compact" data-testid={provider === "shell" ? "launch-shell" : "launch-submenu-start"} disabled={busy || !available || !!unavailable || !selected}>
            启动会话
          </Button>
        </>
      )}
      main={
        <>
          <p className="homecli-launch-directory">
            {machine} / <strong>{space}</strong>
            <br />
            <code>{provider !== "template" && cwd ? cwd : directory}</code>
          </p>
          {!!worktrees?.length && (
            <label className="homecli-launch-field">
              目标工作树
              <Select
                name="checkout"
                value={directory}
                onChange={(event) => {
                  setExplicitDirectory(true);
                  setDirectory(event.target.value);
                }}
              >
                {!checkout && <option value={directory}>{directory}</option>}
                {worktrees.map((tree) => (
                  <option key={tree.root} value={tree.root} disabled={tree.availability === "missing"}>
                    {worktreeLabel(tree)} · {tree.root}
                    {tree.availability === "missing" ? " · 待核对" : ""}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {unavailable && (
            <p role="status" className="hu-hint-text">
              {unavailable}
            </p>
          )}
          <fieldset className="homecli-launch-program">
            <legend>程序</legend>
            <div className="homecli-launch-programs">
              {orderedAgents.map((agent) => {
                const reason = !isEnabled(settings, agent.id) ? "已停用" : !installed.has(agent.id) ? (remoteScope && targetCli.isPending ? "探测中" : unavailable ? "无法探测" : "未安装") : "";
                return (
                  <RadioChoice
                    key={agent.id}
                    variant="card"
                    data-testid="launch-agent"
                    data-agent={agent.id}
                    name="provider"
                    value={agent.id}
                    selected={provider}
                    disabled={!!reason}
                    onSelect={chooseProgram}
                    label={
                      <>
                        <AgentIcon id={agent.id} /> {agent.id === "agy" ? "Antigravity CLI" : agent.displayName}
                        {reason && <small> · {reason}</small>}
                      </>
                    }
                  />
                );
              })}
              <RadioChoice
                variant="card"
                name="provider"
                value="shell"
                selected={provider}
                onSelect={chooseProgram}
                label={
                  <>
                    <AgentIcon id="shell" /> Shell
                  </>
                }
              />
              {(!remoteScope || !!templates?.length) && (
                <RadioChoice
                  variant="card"
                  name="provider"
                  value="template"
                  selected={provider}
                  onSelect={chooseProgram}
                  label={
                    <>
                      <BookOpen size={16} aria-hidden /> 会话模板
                    </>
                  }
                />
              )}
            </div>
          </fieldset>
          <label className="homecli-launch-field">
            会话名称（可选）
            <input type="text" name="name" maxLength={100} autoComplete="off" placeholder="默认使用程序名称" />
          </label>
          <label className="homecli-launch-field">
            打开位置
            <Select name="position" value={position} onChange={(event) => setPosition(event.target.value as typeof position)}>
              <option value="tab">新标签</option>
              {destination.target.kind === "leaf" && !destination.target.direction && <option value="empty">当前空分栏</option>}
              {split &&
                directions.map(([direction, label]) => (
                  <option key={direction} value={direction}>
                    {label}
                  </option>
                ))}
            </Select>
          </label>
          <details className="hu-form-advanced" open={advanced} onToggle={(event) => setAdvanced(event.currentTarget.open)}>
            <DisclosureSummary>启动选项</DisclosureSummary>
            {provider === "shell" && <p className="hu-hint-text">使用目标机的默认 Shell。</p>}
            {entry && (
              <div key={entry.id} className="homecli-launch-config" data-testid="launch-submenu">
                <LaunchConfiguration entry={entry} settings={settings} />
              </div>
            )}
            {provider === "template" && !!templates?.length && (
              <label className="homecli-launch-field">
                目标机模板
                <Select name="template" value={templateName} onChange={(event) => setTemplate(event.target.value)}>
                  {templates?.map(({ name, description, error }) => (
                    <option key={name} value={name} disabled={!!error}>
                      {name} · {error || description}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {provider === "template" && !templates?.length && (
              <p role="status" className="hu-hint-text">
                {templateError ?? (templates ? "目标机没有可用的会话模板。" : "正在读取目标机模板…")}
              </p>
            )}
            {canChooseEnvironment && (
              <label className="homecli-launch-field">
                启动环境
                <Select
                  name="environment"
                  data-testid="launch-environment"
                  value={environment?.id ?? ""}
                  disabled={busy}
                  onChange={(event) => {
                    const profile = ordinaryProfiles.find(({ id }) => id === event.currentTarget.value);
                    setEnvironment(profile && { id: profile.id, revision: profile.revision });
                    setError(undefined);
                  }}
                >
                  <option value="">不使用（默认）</option>
                  {ordinaryProfiles.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {canChooseEnvironment && environmentQuery.isError && (
              <p role="status" className="hu-hint-text">
                {environmentQuery.error.message}
              </p>
            )}
            <div className="homecli-launch-tools">
              <Button type="button" variant="ghost" data-testid="launch-open-settings" onClick={onOpenSettings}>
                智能体设置…
              </Button>
            </div>
          </details>
        </>
      }
    />
  );
}

function LaunchConfiguration({ entry, settings }: { entry: AgentCatalogEntry; settings: AgentSettingsFile }) {
  const user = settings.agents[entry.id];
  const models = entry.options.model ? (entry.options.models ?? []) : [];
  const [query, setQuery] = useState("");
  const [model, setModel] = useState<string>();
  const [effort, setEffort] = useState<string>();
  const [fast, setFast] = useState<boolean>();
  const current = models.find(({ id }) => id === model) ?? models.find(({ id }) => id === user?.model);
  const efforts: readonly string[] = entry.id === "agy" ? AGY_EFFORTS : (current?.efforts ?? []);
  const configuredEffort = user?.effort && efforts.includes(user.effort) ? user.effort : undefined;
  const selectedEffort = effort && efforts.includes(effort) ? effort : undefined;
  const canFast = Boolean(entry.options.fast && current?.fast);
  const selectedFast = fast ?? user?.fast ?? false;
  const matches = models.filter((item) => !query.trim() || scoreText(query, item.label) >= 0 || scoreText(query, item.id) >= 0);

  function selectModel(id: string) {
    const next = models.find((item) => item.id === id);
    if (!next) return;
    setModel(next.id);
    if (effort && !next.efforts.includes(effort)) setEffort(undefined);
    if (!next.fast) setFast(undefined);
  }
  function searchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      const dialog = event.currentTarget.closest<HTMLDialogElement>("dialog[open]");
      if (dialog) {
        // Chromium otherwise uses Escape to clear the model search.
        event.preventDefault();
        requestDialogClose(dialog);
      }
      return;
    }
    if (event.key !== "Enter" || !matches[0]) return;
    event.preventDefault();
    selectModel(matches[0].id);
  }

  return (
    <>
      {models.length > 0 ? (
        <>
          <input type="hidden" name="model" value={current?.id ?? ""} />
          <label className="homecli-launch-menu-search">
            <Search size={14} aria-hidden />
            <EntryInput type="search" aria-label="搜索模型" placeholder="搜索模型…" data-testid="launch-menu-search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={searchKey} />
          </label>
          <div className="homecli-launch-models" role="radiogroup" aria-label="模型">
            {matches.map((item) => (
              <label key={item.id}>
                <input type="radio" name="model-option" value={item.id} checked={current?.id === item.id} onChange={() => selectModel(item.id)} />
                <span>{item.label}</span>
              </label>
            ))}
            {matches.length === 0 ? (
              <p className="homecli-launch-menu-hint" role="status">
                没有匹配的模型
              </p>
            ) : null}
          </div>
        </>
      ) : null}
      {entry.options.model && !models.length ? (
        <label className="homecli-launch-field">
          模型
          <input type="text" name="model" placeholder={user?.model || "使用默认模型"} maxLength={128} value={model ?? ""} onChange={(event) => setModel(event.target.value)} />
        </label>
      ) : null}
      {efforts.length > 0 ? (
        <label className="homecli-launch-field">
          推理档位
          <Select name="effort" value={selectedEffort ?? ""} onChange={(event) => setEffort(event.target.value || undefined)}>
            <option value="">{configuredEffort ? `使用设置（${configuredEffort}）` : "使用设置"}</option>
            {efforts.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
      {canFast ? (
        <label className="homecli-launch-fast">
          <input type="checkbox" name="fast" checked={selectedFast} onChange={(event) => setFast(event.target.checked)} />
          快速模式
        </label>
      ) : null}
      {entry.interactive.prompt !== "none" ? (
        <label className="homecli-launch-field">
          附加提示词
          <textarea rows={2} name="prompt" maxLength={16_384} />
        </label>
      ) : null}
      <label className="homecli-launch-field">
        追加参数（可选）
        <textarea rows={2} name="args" placeholder="每行一个参数" maxLength={32_768} />
      </label>
    </>
  );
}
