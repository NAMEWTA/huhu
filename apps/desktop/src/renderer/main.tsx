import { APPEARANCE_CHANGED, appearanceController, Button, EmptyState, useWorkbenchFeedback } from "@huhu/ui";
import { deferredUi } from "@huhu/ui/deferred";
import { AccessSkinRetry, startAfterAccessSkin } from "@huhu/workbench-app/access-skin";
import {
  checkExitParticipants,
  clearDesktopAutomationLinks,
  runFlushers,
  WindowTitleBar,
  type ExitApproval,
  type VaultHostState,
} from "@huhu/workbench";
import { LaunchPage } from "@huhu/workbench/desktop-launch";
import type { EngineState } from "@huhu/workbench-app";
import type { DesktopWorkbenchEndpoint } from "@huhu/contracts";
import { useEffect, useState, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { exitSaveMessage, isExitSaveReceipt, type PrepareExit, type ReleaseExit } from "../exit-ipc.js";

const DesktopWorkbenchApp = deferredUi(
  "工作台",
  async () => {
    const [view] = await Promise.all([
      import("@huhu/workbench-app/desktop-surface"),
      import("@huhu/workbench-app/workspace-skin").then((m) => m.installWorkspaceSkin()),
    ]);
    type Props = ComponentProps<typeof view.DesktopWorkbenchApp> & { vaultPath: string };
    // The toaster subscribes on mount. Read the receipt only after the workspace and its skin are ready.
    return function LoadedWorkbench({ vaultPath, ...props }: Props) {
      return (
        <>
          <view.DesktopWorkbenchApp {...props} />
          <ExitSaveFeedback vaultPath={vaultPath} />
        </>
      );
    };
  },
  <div className="shell-workbench-loading" role="status">
    <span className="hu-skeleton" />
    正在加载工作台…
  </div>,
).component;

// 首帧：用 localStorage 里缓存的最近一次外观（没有就是默认主题 + 跟随系统），打开 Vault 后再以 Vault 的设置为准
appearanceController().refresh();
syncWindowChromeColors();

function syncWindowChromeColors() {
  const chrome = window.huhuHost?.windowChrome;
  if (!chrome) return;
  const root = getComputedStyle(document.documentElement);
  void chrome
    .setColors({
      background: root.getPropertyValue("--sidebar").trim(),
      foreground: root.getPropertyValue("--text").trim(),
      canvas: root.getPropertyValue("--bg").trim(),
    })
    .catch(() => undefined);
}

function subscribeWindowChromeColors() {
  window.addEventListener(APPEARANCE_CHANGED, syncWindowChromeColors);
  syncWindowChromeColors();
  return () => window.removeEventListener(APPEARANCE_CHANGED, syncWindowChromeColors);
}

function DesktopApp({ vaultPath, onVaultChange }: { vaultPath: string; onVaultChange(vault: VaultHostState): void }) {
  const [endpoint, setEndpointRaw] = useState<DesktopWorkbenchEndpoint | null>(null);
  // 同一端点重复到达时保持引用不变，避免重建连接
  const setEndpoint = (e: DesktopWorkbenchEndpoint | null) =>
    setEndpointRaw((cur) =>
      cur && e && cur.baseUrl === e.baseUrl && cur.host.token === e.host.token && cur.vaultId === e.vaultId ? cur : e,
    );
  const [state, setState] = useState<EngineState>("starting");
  useEffect(() => {
    let generation = 0;
    let disposed = false;
    const update = (state: EngineState) => {
      const current = ++generation;
      setState(state);
      if (state !== "ready") {
        setEndpoint(null);
        return;
      }
      void Promise.all([window.huhuHost.engine(), window.huhuHost.vault.state()]).then(
        ([endpoint, vault]) => {
          if (!disposed && generation === current && vault.path === vaultPath) setEndpoint(endpoint);
        },
        () => {
          if (!disposed && generation === current) setEndpoint(null);
        },
      );
    };
    const off = window.huhuHost.onEngineState(update);
    void window.huhuHost.engineState().then((state) => {
      if (!disposed && generation === 0) update(state);
    });
    return () => {
      disposed = true;
      off();
    };
  }, [vaultPath]);

  return (
    <DesktopWorkbenchApp
      vaultPath={vaultPath}
      endpoint={endpoint}
      state={state}
      onVaultChange={onVaultChange}
      onRestartEngine={() => void window.huhuHost.restartEngine()}
    />
  );
}

function connectWindowExit(): () => void {
  let active: { id: number; controller: AbortController; restore?: () => void } | undefined;
  const release: ReleaseExit = (id) => {
    if (!active || active.id !== id) return;
    const attempt = active;
    active = undefined;
    attempt.controller.abort();
    attempt.restore?.();
  };
  const prepare: PrepareExit = async (id, report) => {
    if (active) release(active.id);
    const controller = new AbortController();
    const attempt: NonNullable<typeof active> = { id, controller };
    active = attempt;
    const { signal } = controller;
    report("checking");
    let approval: ExitApproval | undefined;
    const leave = await checkExitParticipants(
      {
        signal,
        reason: "window",
        async waitForUser(decision) {
          signal.throwIfAborted();
          report("waiting");
          try {
            return await decision;
          } finally {
            if (!signal.aborted) report("checking");
          }
        },
      },
      (accepted) => {
        approval = accepted;
      },
    );
    if (!leave || !approval?.current()) return "stay";
    const previousFocus = document.activeElement;
    const body = document.body;
    const wasInert = body.inert;
    body.inert = true;
    attempt.restore = () => {
      body.inert = wasInert;
      if (!wasInert && previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
    report("flushing");
    const summary = await runFlushers();
    // The renderer is inert before flushing, but a queued input or session
    // boundary can still invalidate an earlier participant. Do not replay it or
    // return a stale positive permission through the existing window-exit IPC.
    return approval.current() ? summary : "stay";
  };
  const unsubscribe = window.huhuHost.onExit(prepare, release);
  return () => {
    unsubscribe();
    if (active) release(active.id);
  };
}

function ExitSaveFeedback({ vaultPath }: { vaultPath: string }) {
  const feedback = useWorkbenchFeedback("exit-save");
  useEffect(() => {
    let active = true;
    void window.huhuHost
      .readExitSave(vaultPath)
      .then((summary) => {
        if (!active || !isExitSaveReceipt(summary)) return;
        const message = exitSaveMessage(summary);
        if (!message) return;
        const acknowledge = () => {
          if (active) void window.huhuHost.acknowledgeExitSave(vaultPath, summary.id).catch(() => undefined);
        };
        feedback(message, "info", { duration: 7000, onDismiss: acknowledge, onAutoClose: acknowledge });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [feedback, vaultPath]);
  return null;
}

/** 切库只替换当前 Vault 的 React 子树，宿主窗口与退出保存监听继续存活。 */
function DesktopRoot() {
  const [vault, setVault] = useState<VaultHostState | "loading" | "failed">("loading");
  useEffect(connectWindowExit, []);
  useEffect(subscribeWindowChromeColors, []);
  function changeVault(next: VaultHostState) {
    clearDesktopAutomationLinks();
    setVault(next);
  }
  function readVault() {
    setVault("loading");
    return window.huhuHost.vault.state().then(setVault, () => setVault("failed"));
  }
  useEffect(() => {
    void readVault();
  }, []);
  if (typeof vault === "string") {
    return (
      <div className="shell-vault-launch">
        <WindowTitleBar />
        {vault === "loading" ? (
          <div className="shell-workbench-loading" role="status">
            <span className="hu-skeleton" />
            正在读取资料库…
          </div>
        ) : (
          <EmptyState title="无法读取资料库状态" action={<Button onClick={() => void readVault()}>重新读取</Button>} />
        )}
      </div>
    );
  }
  if (vault.path === null) return <LaunchPage state={vault} onOpened={changeVault} />;
  return <DesktopApp key={vault.path} vaultPath={vault.path} onVaultChange={changeVault} />;
}

const root = createRoot(document.getElementById("root")!);
startAfterAccessSkin(
  () => root.render(<DesktopRoot />),
  (retry) => root.render(<AccessSkinRetry retry={retry} />),
);
