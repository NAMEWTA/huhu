import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { Select, Button, Dialog, controlMotion, IconButton } from "@huhu/ui";
import { TerminalView } from "@huhu/ui/terminal";
import { Cable, ChevronRight, Monitor, Plus, RotateCcw, Server, Trash2 } from "lucide-react";
import { HcUpdateControl } from "./HcUpdateControl.js";
import { TargetWorkspacePanel } from "./TargetWorkspacePanel.js";
import {
  host,
  terminalToken,
  createRequestId,
  queryKey,
  useCapability,
  useEngine,
  useHasCapability,
  useQueryClient,
} from "@huhu/workbench";
import { readSpaceSelection, rememberSpaceSelection } from "./space-navigation.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import {
  machineAddInput,
  type MachineAddInput,
  type MachineStatus,
  type MachineTerminalView,
} from "../shared/machines.js";

type MachineList = {
  engineHost: string;
  core: { id: string; host: string; version: string } | null;
  local?: { os: string; arch: string; keepsRunningAfterLogout: boolean | null };
  machines: MachineStatus[];
  recent: MachineTerminalView[];
};
type Options = { aliases: string[]; sshAvailable: boolean; platform: string };
type AddResult =
  | { kind: "added" }
  | { kind: "requires-terminal"; reason: string }
  | { kind: "terminal"; terminal: MachineTerminalView };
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
  onChanged?(removedMachineId?: string): void;
  onSpace?(space: Space): void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", {});
  const canChange = useHasCapability("homecli.machines.change");
  const restriction = !desktop
    ? "请在运行服务的桌面应用中管理机器。"
    : vault.data?.readOnly
      ? "资料库只读，无法添加、修改或删除机器。"
      : vault.isError || vault.isLoading
        ? "暂时无法核对资料库写入权限。"
        : !canChange
          ? "当前桌面会话没有机器管理权限。"
          : undefined;
  const canMaintain = !restriction;
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<MachineList>();
  const [options, setOptions] = useState<Options>();
  const [kind, setKind] = useState<"ssh" | "via">("ssh");
  const [draft, setDraft] = useState(emptyMachineDraft);
  const [command, setCommand] = useState("");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [opening, setOpening] = useState(false);
  const [acting, setActing] = useState(false);
  const busy = opening || acting;
  const preparation = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const [interactive, setInteractive] = useState<{ target: MachineAddInput; id: string }>();
  const cancelRemove = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState<
    | { action: "rename" | "shell"; machine: MachineStatus; id: string }
    | { action: "remove"; machine: MachineStatus; coreId: string }
  >();
  const [checkingRemoval, setCheckingRemoval] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const localSummary = useRef<HTMLButtonElement>(null);
  const removeTrigger = useRef<HTMLButtonElement | null>(null);
  const inventoryVersion = useRef(0);
  const removal = useRef<{ id: string; name: string; coreId: string } | null>(null);
  const [maintenanceMachine, setMaintenanceMachine] = useState<string>();
  const requestedSummary = useRef<HTMLButtonElement>(null);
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
    if (!requestedMachine) return;
    setWorkspaceMachine(undefined);
    setMaintenanceMachine(requestedMachine.id);
    setAdding(false);
    setSelection(undefined);
    setOpen(true);
    if (!requestedMachine.id && canMaintain) void prepareMachines();
  }, [desktop, requestedMachine]);

  useEffect(() => () => preparation.current?.abort(), []);

  // Opening the manager must not trap Escape while the host is still starting.
  async function prepareMachines() {
    if (pending.current) return;
    preparation.current?.abort();
    const controller = new AbortController();
    preparation.current = controller;
    inventoryVersion.current++;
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
      applyInventory(current, true);
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (!signal.aborted) {
        preparation.current = null;
        setOpening(false);
      }
    }
  }

  const requestedRowAvailable =
    requestedMachine?.id === "local" || !!snapshot?.machines.some(({ id }) => id === requestedMachine?.id);
  useEffect(() => {
    if (open && requestedMachine && requestedRowAvailable)
      (requestedMachine.id === "local" ? localSummary : requestedSummary).current?.focus();
  }, [open, requestedMachine, requestedRowAvailable]);

  useEffect(() => {
    if (inline && canMaintain)
      void engine.call<Options>("homecli.machines.options", {}).then(setOptions, () => undefined);
  }, [engine, inline, canMaintain]);

  function applyInventory(current: MachineList, notify = false) {
    const target = removal.current;
    if (!target) {
      setSnapshot(current);
      if (notify) onChanged?.();
      return;
    }
    if (!current.core) throw new Error("无法连接原终端服务，删除结果待核对。");
    removal.current = null;
    setCheckingRemoval(false);
    setSnapshot(current);
    if (current.core.id !== target.coreId) {
      onChanged?.();
      throw new Error("终端服务已切换，无法核对原机器的删除结果。");
    }
    setError(undefined);
    qc.setQueryData(queryKey(engine.vaultId, "homecli.machines.list", {}), current);
    const removed = !current.machines.some(({ id }) => id === target.id);
    if (removed) {
      setNotice(`已从本机移除「${target.name}」的连接。`);
      setWorkspaceMachine((id) => (id === target.id ? undefined : id));
      setMaintenanceMachine((id) => (id === target.id ? undefined : id));
      setTerminal((view) => (view?.machineId === target.id ? undefined : view));
      const saved = readSpaceSelection(engine.vaultId);
      const remote = qc.getQueryData<Space[]>(queryKey(engine.vaultId, "homecli.workspaces.list", {}));
      if (saved && remote?.some((space) => space.id === saved && space.machineId === target.id)) {
        const local = qc.getQueryData<Space[]>(queryKey(engine.vaultId, "homecli.workspaces.local.list", {}));
        rememberSpaceSelection(
          engine.vaultId,
          local?.find((space) => !space.hidden && spaceCanLaunch(space))?.id ?? "",
        );
      }
    } else {
      setNotice(`「${target.name}」仍在机器列表中，请核对后重试。`);
      if (
        terminal?.machineId === target.id &&
        current.machines.some((machine) => machine.id === target.id && machine.state === "connected")
      ) {
        setLost(false);
        setAttachVersion((version) => version + 1);
      }
    }
    void qc.invalidateQueries({
      predicate: ({ queryKey: [vaultId, capability] }) =>
        vaultId === engine.vaultId &&
        [
          "homecli.sessions.live",
          "homecli.sessions.observationTargets",
          "homecli.runtime.coreStatus",
          "tasks.dispatch.targets",
          ...(!onChanged ? ["homecli.workspaces.list"] : []),
        ].includes(String(capability)),
    });
    onChanged?.(removed ? target.id : undefined);
  }

  useEffect(() => {
    if (!open && !inline) return;
    let active = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing || pending.current || preparation.current) return;
      const version = inventoryVersion.current;
      refreshing = true;
      try {
        const current = await engine.call<MachineList>("homecli.machines.list", {});
        if (active && version === inventoryVersion.current) applyInventory(current);
      } catch (failure) {
        if (active && version === inventoryVersion.current && !preparation.current && !pending.current)
          setError(failure instanceof Error ? failure.message : String(failure));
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

  async function action(work: () => Promise<void>, removing?: { id: string; name: string; coreId: string }) {
    if (preparation.current || pending.current) return;
    inventoryVersion.current++;
    pending.current = true;
    setActing(true);
    setError(undefined);
    setNotice(undefined);
    if (removing) {
      removal.current = removing;
      setCheckingRemoval(true);
    }
    const failures: string[] = [];
    try {
      try {
        await work();
      } catch (failure) {
        if (!removing) throw failure;
        failures.push(failure instanceof Error ? failure.message : String(failure));
      }
      const current = await engine.call<MachineList>("homecli.machines.list", {});
      applyInventory(current, true);
    } catch (failure) {
      failures.push(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (removing) setSelection(undefined);
      if (failures.length) setError(failures.join(" · "));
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
      const result = await engine.call<AddResult>(
        "homecli.machines.add",
        { target, id, interactive: visible },
        { write: true },
      );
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
    setNotice(undefined);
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
    const target = machineAddInput.safeParse(
      kind === "ssh"
        ? { kind, target: data.get("target"), ...fields }
        : { kind, command: data.get("target"), ...fields },
    );
    if (!target.success) {
      setError(target.error.issues[0]?.message ?? "请检查机器参数");
      return;
    }
    void add(target.data, terminalId(), false);
  }

  function removeMachine() {
    if (
      !canMaintain ||
      selection?.action !== "remove" ||
      !snapshot?.core ||
      selection.coreId !== snapshot.core.id ||
      removal.current
    )
      return;
    const target = select(selection.machine);
    void action(
      async () => {
        await engine.call("homecli.machines.change", { target, action: "remove" }, { write: true });
      },
      { ...target, coreId: selection.coreId },
    );
  }

  function submitSelection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection || selection.action === "remove") return;
    const target = select(selection.machine);
    const data = new FormData(event.currentTarget);
    void action(async () => {
      switch (selection.action) {
        case "shell":
          show(
            await engine.call<MachineTerminalView>(
              "homecli.machines.shell",
              { target, id: selection.id, ...(data.get("cwd") && { cwd: data.get("cwd") }) },
              { write: true },
            ),
          );
          break;
        case "rename":
          await engine.call(
            "homecli.machines.change",
            { target, action: "rename", name: data.get("name") },
            { write: true },
          );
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
    ...(snapshot?.machines ?? [])
      .filter(({ id }) => id !== "local" && id !== snapshot?.core?.id && id !== snapshot?.core?.host)
      .map((machine) => ({
        ...machine,
        platform: [machine.os, machine.arch].filter(Boolean).join(" "),
        keep: machine.keepsRunningAfterLogout,
        machine,
      })),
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
        const maintenanceOpen = maintenanceMachine === row.id;
        const target = row.target || "未提供连接目标";
        const login = () => {
          if (machine)
            void action(async () =>
              show(
                await engine.call<MachineTerminalView>(
                  "homecli.machines.maintenance",
                  { target: select(machine), action: "login", id: terminalId() },
                  { write: true },
                ),
              ),
            );
        };
        const connect = async () => {
          if (pending.current || !machine) return;
          setConnecting(row.id);
          try {
            await action(async () => {
              const result = await engine.call<MachineStatus>("homecli.machines.connect", select(machine), {
                write: true,
              });
              if (result.state !== "connected") setError(result.why ?? "目标机尚未连接");
            });
          } finally {
            setConnecting(undefined);
          }
        };
        return (
          <li
            key={row.id}
            className="homecli-machine-entry"
            data-testid="homecli-machine-entry"
            data-machine-id={row.id}
          >
            <div className="homecli-machine-overview">
              <div className="homecli-machine-summary">
                <Button
                  ref={machine ? (requestedMachine?.id === row.id ? requestedSummary : undefined) : localSummary}
                  type="button"
                  variant="ghost"
                  layout="disclosure"
                  title={`${row.name} · ${target} · ${status} · 维护操作`}
                  aria-expanded={maintenanceOpen}
                  aria-controls={`${aliases}-ops-${row.id}`}
                  onClick={() => setMaintenanceMachine(maintenanceOpen ? undefined : row.id)}
                >
                  <ChevronRight className={controlMotion.chevron} size={14} aria-hidden />
                  <span className="homecli-machine-fields">
                    <Device size={15} aria-hidden />
                    <strong>{row.name}</strong>
                    <code>{target}</code>
                    <span className="homecli-machine-summary-state homecli-machine-connection" data-state={state}>
                      <span className="homecli-machine-dot" aria-hidden />
                      <span>{status}</span>
                    </span>
                  </span>
                </Button>
                {machine?.why && <p className="homecli-machine-failure">{machine.why}</p>}
              </div>
              {machine && canMaintain && (
                <IconButton
                  icon={Trash2}
                  rowAction="always"
                  controlSize="compact"
                  label={`删除机器 ${row.name}`}
                  disabled={busy || !snapshot?.core || checkingRemoval}
                  onClick={(event) => {
                    if (!snapshot?.core) return;
                    removeTrigger.current = event.currentTarget;
                    setError(undefined);
                    setNotice(undefined);
                    setSelection({ machine, action: "remove", coreId: snapshot.core.id });
                  }}
                />
              )}
              {canMaintain && (
                <div className="homecli-machine-detail-actions">
                  {machine && canConnect && (
                    <IconButton
                      rowAction="always"
                      icon={retry ? RotateCcw : Cable}
                      label={`${retry ? "重试连接" : "连接"} ${row.name}`}
                      disabled={busy || state === "connecting"}
                      onClick={() => void connect()}
                    />
                  )}
                  {machine && loginRequired && (
                    <Button variant="ghost" controlSize="compact" disabled={busy} onClick={login}>
                      {fingerprint ? "确认指纹" : "登录"}
                    </Button>
                  )}
                  <HcUpdateControl machine={machine} row onChanged={() => void action(async () => undefined)} />
                </div>
              )}
            </div>
            <div id={`${aliases}-ops-${row.id}`} hidden={!maintenanceOpen}>
              <div className="homecli-machine-details">
                <code>{machine ? target : snapshot?.engineHost || target}</code>
                <span>
                  {[
                    row.version ? `服务版本 ${row.version}` : "服务版本待核对",
                    row.platform,
                    row.keep === true ? "登出后保活" : row.keep === false ? "登出后可能停止" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <div className="row">
                  {maintenanceOpen && machine && canMaintain && (
                    <>
                      <Button
                        variant="ghost"
                        controlSize="compact"
                        disabled={busy}
                        onClick={() => setWorkspaceMachine(machine.id)}
                      >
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
                      <Button
                        variant="ghost"
                        controlSize="compact"
                        disabled={busy || machine.state !== "connected"}
                        onClick={() => setSelection({ machine, action: "shell", id: terminalId() })}
                      >
                        打开 Shell
                      </Button>
                      {!loginRequired && (
                        <Button variant="ghost" controlSize="compact" disabled={busy} onClick={login}>
                          登录
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        controlSize="compact"
                        disabled={busy}
                        onClick={() => setSelection({ machine, action: "rename", id: terminalId() })}
                      >
                        重命名
                      </Button>
                    </>
                  )}
                  {maintenanceOpen && canMaintain && (
                    <HcUpdateControl
                      machine={machine}
                      showResult={false}
                      onChanged={() => void action(async () => undefined)}
                    />
                  )}
                </div>
              </div>
            </div>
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
        setMaintenanceMachine(undefined);
        setAdding(inline);
        setSelection(undefined);
        setOpen(true);
        if (canMaintain) void prepareMachines();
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
            {canMaintain && addButton}
          </header>
          {restriction && <p role="status">{restriction}</p>}
          {notice && <p role="status">{notice}</p>}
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
        actions={
          !adding &&
          !selection &&
          !activeMachine && (
            <Button disabled={acting} onClick={closeMachines}>
              关闭
            </Button>
          )
        }
        error={error}
        onClose={closeMachines}
        {...(returnFocusRef && { returnFocusRef })}
        titleActions={
          canMaintain && (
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
                if (!adding)
                  void engine.call<Options>("homecli.machines.options", {}).then(setOptions, () => undefined);
              }}
            />
          )
        }
      >
        {!inline ? machineRows : null}
        {!inline && notice && <p role="status">{notice}</p>}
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
          <form
            className="homecli-hc-machine-form"
            aria-label={`${selection.machine.name} 的操作`}
            onSubmit={submitSelection}
          >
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
        {canMaintain ? (
          <section id={`${aliases}-add`} hidden={!adding}>
            {options?.sshAvailable === false ? (
              <p role="status">Engine 宿主缺少 OpenSSH 客户端。安装 OpenSSH 后可使用 SSH 目标，也可使用自定义命令。</p>
            ) : null}
            {options?.platform === "win32" ? <p>Windows 的 SSH 登录支持密钥或 ssh-agent。</p> : null}
            <form
              className="homecli-hc-machine-form"
              aria-label="添加机器"
              onSubmit={submitAdd}
              onChange={() => setInteractive(undefined)}
            >
              <div className="hu-field">
                <label htmlFor={`${aliases}-kind`}>连接方式</label>
                <Select
                  id={`${aliases}-kind`}
                  ref={addKind}
                  value={kind}
                  onChange={(event) => setKind(event.target.value === "via" ? "via" : "ssh")}
                >
                  <option value="ssh">OpenSSH</option>
                  <option value="via">自定义命令 --via</option>
                </Select>
              </div>
              <div className="hu-field">
                <label htmlFor={`${aliases}-target`}>
                  {kind === "ssh" ? "OpenSSH 目标或 Host 别名" : "自定义命令"}
                </label>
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
              {kind === "via" ? (
                <p id={`${aliases}-help`}>命令将在运行 Huhu 服务的机器上执行，必须原样转发输入输出并能无交互地运行。</p>
              ) : null}
              <div className="hu-field">
                <label htmlFor={`${aliases}-name`}>机器名称</label>
                <input
                  id={`${aliases}-name`}
                  className="hu-input"
                  name="name"
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
                  required={kind === "via"}
                />
              </div>
              <div className="hu-field">
                <label htmlFor={`${aliases}-session`}>服务会话名称</label>
                <input
                  id={`${aliases}-session`}
                  className="hu-input"
                  name="session"
                  value={draft.session}
                  onChange={(event) => setDraft({ ...draft, session: event.currentTarget.value })}
                />
              </div>
              <div>
                <input
                  id={`${aliases}-temporary`}
                  type="checkbox"
                  name="temporary"
                  checked={draft.temporary}
                  onChange={(event) => setDraft({ ...draft, temporary: event.currentTarget.checked })}
                />{" "}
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
          <p role="status">{restriction}</p>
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
                    const version = inventoryVersion.current;
                    if (!pending.current) {
                      void engine
                        .call<MachineList>("homecli.machines.list", {})
                        .then((current) => {
                          if (version === inventoryVersion.current) applyInventory(current);
                        })
                        .catch((failure: unknown) => {
                          if (version === inventoryVersion.current)
                            setError(failure instanceof Error ? failure.message : String(failure));
                        });
                    }
                  }}
                />
              </div>
            )}
          </section>
        ) : null}
        {snapshot?.recent.length ? (
          <section>
            <Button
              type="button"
              variant="ghost"
              layout="disclosure"
              aria-expanded={recentOpen}
              aria-controls={`${aliases}-recent`}
              onClick={() => setRecentOpen(!recentOpen)}
            >
              <ChevronRight className={controlMotion.chevron} size={14} aria-hidden />
              近期终端
            </Button>
            <ul id={`${aliases}-recent`} hidden={!recentOpen} aria-label="近期终端">
              {snapshot.recent.map((entry) => (
                <li key={entry.id}>
                  <Button disabled={busy} onClick={() => reopen(entry.id)}>
                    {entry.label} · {entry.address}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </Dialog>
      <Dialog
        open={selection?.action === "remove"}
        layout="confirmation"
        title={`删除机器「${selection?.machine.name ?? ""}」？`}
        initialFocusRef={cancelRemove}
        returnFocusRef={removeTrigger}
        resolveReturnFocus={() => localSummary.current}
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
              autoFocus
              disabled={busy}
              onClick={() => {
                setSelection(undefined);
                setError(undefined);
              }}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={
                !canMaintain ||
                !snapshot?.core ||
                (selection?.action === "remove" && selection.coreId !== snapshot.core.id)
              }
              onClick={removeMachine}
            >
              确认删除
            </Button>
          </>
        }
      >
        <p>将从本机移除连接和侧栏入口。远端终端仍会运行，远端文件和 SSH 主机配置均保留。</p>
      </Dialog>
    </>
  );
}
