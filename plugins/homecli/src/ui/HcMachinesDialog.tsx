import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { Select, Button, Dialog, DisclosureSummary, IconButton, TerminalView } from "@huhu/ui";
import { Cable, Monitor, Plus, RotateCcw, Server } from "lucide-react";
import { HcUpdateControl } from "./HcUpdateControl.js";
import { TargetWorkspacePanel } from "./TargetWorkspacePanel.js";
import { host, terminalToken, createRequestId, useCapability, useEngine } from "@huhu/workbench";
import type { Space } from "../shared/space.js";
import { machineAddInput, type MachineAddInput, type MachineStatus, type MachineTerminalView } from "../shared/machines.js";

type MachineList = {
  engineHost: string;
  core: { version: string } | null;
  local?: { os: string; arch: string; keepsRunningAfterLogout: boolean | null };
  machines: MachineStatus[];
  recent: MachineTerminalView[];
};
type Options = { aliases: string[]; sshAvailable: boolean; platform: string };
type AddResult = { kind: "added" } | { kind: "requires-terminal"; reason: string } | { kind: "terminal"; terminal: MachineTerminalView };
const emptyMachineDraft = { sshTarget: "", name: "", session: "", temporary: false };

const terminalId = () => `hc-terminal-${createRequestId()}`;
const select = ({ id, name }: MachineStatus) => ({ id, name });
export const machineStateLabel: Record<string, string> = {
  connected: "已连接",
  disconnected: "未连接",
  connecting: "连接中",
  needs_login: "需要登录",
  auth_failed: "需要登录",
  host_key: "需要确认指纹",
  needs_fingerprint: "需要确认指纹",
  needs_update: "需要更新",
  incompatible: "需要更新",
  hc_missing: "需要更新",
  unreachable: "连接失败",
  failed: "连接失败",
};

export function HcMachinesDialog({
  desktop,
  inline = false,
  showTrigger = true,
  requestedMachine,
  onChanged,
  onSpace,
  returnFocusRef,
}: {
  desktop: boolean;
  inline?: boolean;
  showTrigger?: boolean;
  requestedMachine?: { id?: string; request: string } | undefined;
  onChanged?(): void;
  onSpace?(space: Space): void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const engine = useEngine();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", {});
  const canMaintain = desktop && vault.data?.readOnly !== true;
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<MachineList>();
  const [options, setOptions] = useState<Options>();
  const [kind, setKind] = useState<"ssh" | "via">("ssh");
  const [draft, setDraft] = useState(emptyMachineDraft);
  const [command, setCommand] = useState("");
  const [error, setError] = useState<string>();
  const [opening, setOpening] = useState(false);
  const [acting, setActing] = useState(false);
  const busy = opening || acting;
  const preparation = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const [interactive, setInteractive] = useState<{ target: MachineAddInput; id: string }>();
  const cancelRemove = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState<{ action: "rename" | "remove" | "shell"; machine: MachineStatus; id: string }>();
  const [expandedMachine, setExpandedMachine] = useState<string>();
  const [maintenanceMachine, setMaintenanceMachine] = useState<string>();
  const requestedSummary = useRef<HTMLElement>(null);
  const [adding, setAdding] = useState(false);
  const addKind = useRef<HTMLSelectElement>(null);
  const [connecting, setConnecting] = useState<string>();
  const [workspaceMachine, setWorkspaceMachine] = useState<string>();
  const [terminal, setTerminal] = useState<MachineTerminalView>();
  const [attachVersion, setAttachVersion] = useState(0);
  const [lost, setLost] = useState(false);
  const aliases = useId();
  useEffect(() => {
    if (open && adding) addKind.current?.focus();
  }, [open, adding]);
  useEffect(() => {
    if (!requestedMachine || (requestedMachine.id && !desktop)) return;
    setWorkspaceMachine(undefined);
    setExpandedMachine(requestedMachine.id);
    setAdding(false);
    setSelection(undefined);
    setOpen(true);
    if (!requestedMachine.id && desktop) void prepareMachines();
  }, [desktop, requestedMachine]);

  useEffect(() => () => preparation.current?.abort(), []);

  // Opening the manager must not trap Escape while the host is still starting.
  async function prepareMachines() {
    if (pending.current) return;
    preparation.current?.abort();
    const controller = new AbortController();
    preparation.current = controller;
    const { signal } = controller;
    setOpening(true);
    setError(undefined);
    try {
      const next = await engine.call<Options>("homecli.machines.options", {}, { signal });
      if (signal.aborted) return;
      setOptions(next);
      await engine.call("homecli.machines.open", {}, { write: true, signal });
      if (signal.aborted) return;
      const current = await engine.call<MachineList>("homecli.machines.list", {}, { signal });
      if (signal.aborted) return;
      setSnapshot(current);
      onChanged?.();
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (!signal.aborted) {
        preparation.current = null;
        setOpening(false);
      }
    }
  }

  const requestedRowAvailable = requestedMachine?.id === "local" || !!snapshot?.machines.some(({ id }) => id === requestedMachine?.id);
  useEffect(() => {
    if (open && requestedMachine && requestedRowAvailable) requestedSummary.current?.focus();
  }, [open, requestedMachine, requestedRowAvailable]);

  useEffect(() => {
    if (inline) void engine.call<Options>("homecli.machines.options", {}).then(setOptions, () => undefined);
  }, [engine, inline]);

  useEffect(() => {
    if (!open && !inline) return;
    let active = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const current = await engine.call<MachineList>("homecli.machines.list", {});
        if (active) setSnapshot(current);
      } catch (failure) {
        if (active && !preparation.current && !pending.current) setError(failure instanceof Error ? failure.message : String(failure));
      } finally {
        refreshing = false;
      }
    };
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [engine, inline, open]);

  async function action(work: () => Promise<void>) {
    if (preparation.current || pending.current) return;
    pending.current = true;
    setActing(true);
    setError(undefined);
    try {
      await work();
      setSnapshot(await engine.call<MachineList>("homecli.machines.list", {}));
      onChanged?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      pending.current = false;
      setActing(false);
    }
  }

  function show(view: MachineTerminalView) {
    setLost(false);
    setTerminal(view);
    setAttachVersion((version) => version + 1);
  }

  function add(target: MachineAddInput, id: string, visible: boolean) {
    return action(async () => {
      const result = await engine.call<AddResult>("homecli.machines.add", { target, id, interactive: visible }, { write: true });
      if (result.kind === "requires-terminal") {
        setInteractive({ target, id });
        setError(result.reason);
      } else {
        setInteractive(undefined);
        setDraft(emptyMachineDraft);
        setCommand("");
        setKind("ssh");
        if (result.kind === "terminal") show(result.terminal);
      }
    });
  }

  function closeMachines() {
    if (pending.current) return;
    preparation.current?.abort();
    preparation.current = null;
    setOpening(false);
    setOpen(false);
    setAdding(false);
    setCommand("");
    setInteractive(undefined);
    setError(undefined);
    onChanged?.();
  }

  function submitAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {
      ...(data.get("name") && { name: data.get("name") }),
      ...(data.get("session") && { session: data.get("session") }),
      temporary: data.has("temporary"),
    };
    const target = machineAddInput.safeParse(kind === "ssh" ? { kind, target: data.get("target"), ...fields } : { kind, command: data.get("target"), ...fields });
    if (!target.success) {
      setError(target.error.issues[0]?.message ?? "请检查机器参数");
      return;
    }
    void add(target.data, terminalId(), false);
  }

  function submitSelection(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!selection) return;
    const target = select(selection.machine);
    const data = event ? new FormData(event.currentTarget) : undefined;
    void action(async () => {
      switch (selection.action) {
        case "shell":
          show(await engine.call<MachineTerminalView>("homecli.machines.shell", { target, id: selection.id, ...(data?.get("cwd") && { cwd: data.get("cwd") }) }, { write: true }));
          break;
        case "rename":
          await engine.call("homecli.machines.change", { target, action: "rename", name: data?.get("name") }, { write: true });
          break;
        case "remove":
          await engine.call("homecli.machines.change", { target, action: "remove" }, { write: true });
          break;
      }
      setSelection(undefined);
    });
  }

  function reopen(id: string) {
    void action(async () => show(await engine.call<MachineTerminalView>("homecli.machines.terminal", { id })));
  }

  const activeMachine = snapshot?.machines.find(({ id }) => id === workspaceMachine);
  const rows = [
    {
      id: "local",
      name: "本机",
      target: "本机终端服务",
      state: snapshot?.core ? "connected" : snapshot ? "disconnected" : "connecting",
      version: snapshot?.core?.version,
      platform: [snapshot?.local?.os, snapshot?.local?.arch].filter(Boolean).join(" "),
      keep: snapshot?.local?.keepsRunningAfterLogout,
    },
    ...(snapshot?.machines ?? []).map((machine) => ({ ...machine, platform: [machine.os, machine.arch].filter(Boolean).join(" "), keep: machine.keepsRunningAfterLogout, machine })),
  ];
  const machineRows = (
    <ul className="homecli-machine-list" aria-label="终端机器">
      {rows.map((row) => {
        const machine = "machine" in row ? row.machine : undefined;
        const Device = machine ? Server : Monitor;
        const state = connecting === row.id ? "connecting" : row.state;
        const status = machineStateLabel[state] ?? "未连接";
        const retry = state === "unreachable" || state === "failed";
        const canConnect = retry || state === "disconnected" || state === "connecting";
        const fingerprint = state === "host_key" || state === "needs_fingerprint";
        const loginRequired = fingerprint || state === "needs_login" || state === "auth_failed";
        const maintenanceOpen = maintenanceMachine === row.id && expandedMachine === row.id;
        const target = row.target || "未提供连接目标";
        const login = () => {
          if (machine) void action(async () => show(await engine.call<MachineTerminalView>("homecli.machines.maintenance", { target: select(machine), action: "login", id: terminalId() }, { write: true })));
        };
        const connect = async () => {
          if (pending.current || !machine) return;
          setConnecting(row.id);
          try {
            await action(async () => {
              const result = await engine.call<MachineStatus>("homecli.machines.connect", select(machine), { write: true });
              if (result.state !== "connected") setError(result.why ?? "目标机尚未连接");
            });
          } finally {
            setConnecting(undefined);
          }
        };
        return (
          <li key={row.id} className="homecli-machine-entry" data-testid="homecli-machine-entry" data-machine-id={row.id}>
            <details
              open={expandedMachine === row.id}
              onToggle={(event) => {
                if (event.currentTarget.open) setExpandedMachine(row.id);
                else setExpandedMachine((current) => (current === row.id ? undefined : current));
              }}
            >
              <DisclosureSummary ref={requestedMachine?.id === row.id ? requestedSummary : undefined} title={`${row.name} · ${target} · ${status}`}>
                <span className="homecli-machine-fields">
                  <Device size={15} aria-hidden />
                  <strong>{row.name}</strong>
                  <code>{target}</code>
                  <span className="homecli-machine-summary-state homecli-machine-connection" data-state={state}>
                    <span className="homecli-machine-dot" aria-hidden />
                    <span>{status}</span>
                  </span>
                </span>
              </DisclosureSummary>
              <div className="homecli-machine-details">
                <strong>{row.name}</strong>
                <code>{machine ? target : snapshot?.engineHost || target}</code>
                <span>{status}</span>
                <span>{[row.version ? `服务版本 ${row.version}` : "服务版本待核对", row.platform, row.keep === true ? "登出后保活" : row.keep === false ? "登出后可能停止" : null].filter(Boolean).join(" · ")}</span>
                {machine?.why && <p className="homecli-machine-failure">{machine.why}</p>}
                <div className="homecli-machine-detail-actions">
                  {machine && canMaintain && loginRequired && (
                    <Button variant="ghost" controlSize="compact" disabled={busy} onClick={login}>
                      {fingerprint ? "确认指纹" : "登录"}
                    </Button>
                  )}
                  {desktop && (
                    <Button variant="ghost" controlSize="compact" aria-expanded={maintenanceOpen} aria-controls={`${aliases}-ops-${row.id}`} onClick={() => setMaintenanceMachine(maintenanceOpen ? undefined : row.id)}>
                      维护操作
                    </Button>
                  )}
                </div>
                <div id={`${aliases}-ops-${row.id}`} className="row" hidden={!maintenanceOpen}>
                  {maintenanceOpen && machine && (
                    <>
                      <Button variant="ghost" controlSize="compact" disabled={busy} onClick={() => setWorkspaceMachine(machine.id)}>
                        工作区
                      </Button>
                      {!machine.os && machine.state === "connected" && (
                        <Button
                          variant="ghost"
                          controlSize="compact"
                          disabled={busy}
                          onClick={() =>
                            void action(async () => {
                              await engine.call("homecli.machines.inspect", select(machine));
                            })
                          }
                        >
                          系统信息
                        </Button>
                      )}
                      {canMaintain && (
                        <>
                          <Button variant="ghost" controlSize="compact" disabled={busy || machine.state !== "connected"} onClick={() => setSelection({ machine, action: "shell", id: terminalId() })}>
                            打开 Shell
                          </Button>
                          {!loginRequired && (
                            <Button variant="ghost" controlSize="compact" disabled={busy} onClick={login}>
                              登录
                            </Button>
                          )}
                          <Button variant="ghost" controlSize="compact" disabled={busy} onClick={() => setSelection({ machine, action: "rename", id: terminalId() })}>
                            重命名
                          </Button>
                          <Button variant="ghost" controlSize="compact" disabled={busy} onClick={() => setSelection({ machine, action: "remove", id: terminalId() })}>
                            移除
                          </Button>
                        </>
                      )}
                    </>
                  )}
                  {maintenanceOpen && canMaintain && <HcUpdateControl machine={machine} showResult={false} onChanged={() => void action(async () => undefined)} />}
                </div>
              </div>
            </details>
            {machine && canMaintain && canConnect && (
              <span className="homecli-machine-connect">
                <IconButton rowAction="always" icon={retry ? RotateCcw : Cable} label={`${retry ? "重试连接" : "连接"} ${row.name}`} disabled={busy || state === "connecting"} onClick={() => void connect()} />
              </span>
            )}
            {canMaintain && <HcUpdateControl machine={machine} row onChanged={() => void action(async () => undefined)} />}
          </li>
        );
      })}
    </ul>
  );
  const addButton = (
    <Button
      icon={inline ? Plus : Server}
      variant={inline ? "secondary" : "ghost"}
      {...(!inline && { layout: "item" })}
      onClick={() => {
        setWorkspaceMachine(undefined);
        setExpandedMachine(undefined);
        setAdding(inline);
        setSelection(undefined);
        setOpen(true);
        if (desktop) void prepareMachines();
      }}
      aria-label={inline ? "添加机器" : "机器管理"}
    >
      <span className="homecli-sidebar-label">{inline ? "添加机器" : "机器管理"}</span>
    </Button>
  );
  return (
    <>
      {inline ? (
        <section className="hu-settings-section hu-card" aria-label="机器">
          <header className="homecli-tools-section-head">
            <h2>机器</h2>
            {desktop && addButton}
          </header>
          {error && !open ? <p role="alert">{error}</p> : null}
          {machineRows}
        </section>
      ) : (
        showTrigger && addButton
      )}
      <Dialog
        open={open}
        title="机器管理"
        layout="form"
        compact
        narrowGutters="compact"
        dismissOnBackdrop={desktop && !workspaceMachine && !selection}
        busy={acting}
        error={error}
        onClose={closeMachines}
        {...(returnFocusRef && { returnFocusRef })}
        titleActions={
          desktop && (
            <IconButton
              icon={Plus}
              label="添加机器"
              disabled={busy}
              aria-expanded={adding}
              aria-controls={`${aliases}-add`}
              onClick={() => {
                setAdding(!adding);
                setWorkspaceMachine(undefined);
                setSelection(undefined);
                if (!adding) void engine.call<Options>("homecli.machines.options", {}).then(setOptions, () => undefined);
              }}
            />
          )
        }
      >
        {!inline ? machineRows : null}
        {activeMachine ? (
          <TargetWorkspacePanel
            key={activeMachine.id}
            machine={activeMachine}
            registeredMachines={snapshot?.machines ?? []}
            {...(onSpace && {
              onSpace: (space: Space) => {
                onSpace(space);
                closeMachines();
              },
            })}
          />
        ) : null}
        {selection && selection.action !== "remove" ? (
          <form className="homecli-hc-machine-form" aria-label={`${selection.machine.name} 的操作`} onSubmit={submitSelection}>
            {selection.action === "shell" ? (
              <label className="hu-field">
                目标机目录
                <input className="hu-input" name="cwd" placeholder="默认目录" />
              </label>
            ) : null}
            {selection.action === "rename" ? (
              <label className="hu-field">
                新名称
                <input className="hu-input" name="name" required defaultValue={selection.machine.name} />
              </label>
            ) : null}
            <div className="row">
              <Button onClick={() => setSelection(undefined)}>取消</Button>
              <Button type="submit" disabled={busy}>
                确认
              </Button>
            </div>
          </form>
        ) : null}
        {desktop ? (
          <section id={`${aliases}-add`} hidden={!adding}>
            {options?.sshAvailable === false ? <p role="status">Engine 宿主缺少 OpenSSH 客户端。安装 OpenSSH 后可使用 SSH 目标，也可使用自定义命令。</p> : null}
            {options?.platform === "win32" ? <p>Windows 的 SSH 登录支持密钥或 ssh-agent。</p> : null}
            <form className="homecli-hc-machine-form" aria-label="添加机器" onSubmit={submitAdd} onChange={() => setInteractive(undefined)}>
              <div className="hu-field">
                <label htmlFor={`${aliases}-kind`}>连接方式</label>
                <Select id={`${aliases}-kind`} ref={addKind} value={kind} onChange={(event) => setKind(event.target.value === "via" ? "via" : "ssh")}>
                  <option value="ssh">OpenSSH</option>
                  <option value="via">自定义命令 --via</option>
                </Select>
              </div>
              <div className="hu-field">
                <label htmlFor={`${aliases}-target`}>{kind === "ssh" ? "OpenSSH 目标或 Host 别名" : "自定义命令"}</label>
                <input
                  id={`${aliases}-target`}
                  className="hu-input"
                  name="target"
                  list={kind === "ssh" ? aliases : undefined}
                  aria-describedby={kind === "via" ? `${aliases}-help` : undefined}
                  value={kind === "ssh" ? draft.sshTarget : command}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    if (kind === "ssh") setDraft((current) => ({ ...current, sshTarget: value }));
                    else setCommand(value);
                  }}
                  required
                />
              </div>
              <datalist id={aliases}>
                {options?.aliases.map((alias) => (
                  <option key={alias} value={alias} />
                ))}
              </datalist>
              {kind === "via" ? <p id={`${aliases}-help`}>命令将在运行 Huhu 服务的机器上执行，必须原样转发输入输出并能无交互地运行。</p> : null}
              <div className="hu-field">
                <label htmlFor={`${aliases}-name`}>机器名称</label>
                <input id={`${aliases}-name`} className="hu-input" name="name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })} required={kind === "via"} />
              </div>
              <div className="hu-field">
                <label htmlFor={`${aliases}-session`}>服务会话名称</label>
                <input id={`${aliases}-session`} className="hu-input" name="session" value={draft.session} onChange={(event) => setDraft({ ...draft, session: event.currentTarget.value })} />
              </div>
              <div>
                <input id={`${aliases}-temporary`} type="checkbox" name="temporary" checked={draft.temporary} onChange={(event) => setDraft({ ...draft, temporary: event.currentTarget.checked })} />{" "}
                <label htmlFor={`${aliases}-temporary`}>临时机器</label>
              </div>
              <div className="row">
                <Button type="submit" disabled={busy}>
                  添加
                </Button>
                {interactive ? (
                  <Button disabled={busy} onClick={() => void add(interactive.target, interactive.id, true)}>
                    在终端中继续
                  </Button>
                ) : null}
              </div>
            </form>
          </section>
        ) : (
          <p>请在 Engine 宿主的桌面应用维护机器。</p>
        )}
        {terminal ? (
          <section aria-label={terminal.label}>
            <div className="row">
              <strong>
                {terminal.label} · {terminal.address}
              </strong>
              {lost ? (
                <Button disabled={busy} onClick={() => reopen(terminal.id)}>
                  重新附着
                </Button>
              ) : null}
              <Button onClick={() => setTerminal(undefined)}>收起终端</Button>
            </div>
            {terminal.exitCode !== undefined ? (
              <p role="status">终端已结束{terminal.exitCode === null ? "" : `（${terminal.exitCode}）`}</p>
            ) : (
              <div className="homecli-hc-machine-terminal">
                <TerminalView
                  writeClipboard={host()?.copyText}
                  key={`${terminal.id}:${attachVersion}`}
                  baseUrl={engine.endpoint.baseUrl}
                  token={terminalToken(engine.endpoint)}
                  sessionId={terminal.id}
                  ariaLabel={terminal.label}
                  onExit={(reason) => {
                    if (reason === "lost") setLost(true);
                    void engine
                      .call<MachineList>("homecli.machines.list", {})
                      .then(setSnapshot)
                      .catch(() => undefined);
                  }}
                />
              </div>
            )}
          </section>
        ) : null}
        {snapshot?.recent.length ? (
          <details>
            <DisclosureSummary>近期终端</DisclosureSummary>
            <ul aria-label="近期终端">
              {snapshot.recent.map((entry) => (
                <li key={entry.id}>
                  <Button disabled={busy} onClick={() => reopen(entry.id)}>
                    {entry.label} · {entry.address}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Dialog>
      <Dialog
        open={selection?.action === "remove"}
        title={`移除机器「${selection?.machine.name ?? ""}」？`}
        initialFocusRef={cancelRemove}
        busy={busy}
        error={error ?? null}
        onClose={() => {
          setSelection(undefined);
          setError(undefined);
        }}
        actions={
          <>
            <Button
              ref={cancelRemove}
              disabled={busy}
              onClick={() => {
                setSelection(undefined);
                setError(undefined);
              }}
            >
              取消
            </Button>
            <Button variant="danger" loading={busy} onClick={() => submitSelection()}>
              确认移除
            </Button>
          </>
        }
      >
        <p>将从此终端服务移除机器连接，远端终端仍继续运行。</p>
      </Dialog>
    </>
  );
}
