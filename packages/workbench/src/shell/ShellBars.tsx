import { ContentButton } from "@huhu/ui/controls";
import type { PluginStatus, Settings } from "@huhu/contracts";
import { ThemeSwitch, appearanceController, useResolvedMode, useWorkbenchFeedback, type Appearance } from "@huhu/ui";
import { Command, Keyboard, Activity, Cable, Blocks } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import type { StoreApi } from "zustand/vanilla";
import { type VaultMetadata, useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { openSettings, type UiState } from "../state/ui-store.js";
import { StatusCommandsContext, useStatusCommands, type StatusCommand } from "./status-commands.js";

export function ThemeToggle() {
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback();
  const dark = useResolvedMode() === "dark";
  const pending = useMemo<{ target: Appearance | null }>(() => ({ target: null }), [engine]);

  async function toggle(nextDark: boolean) {
    const controller = appearanceController();
    const previous = controller.get();
    const writing = pending.target !== null;
    controller.setForVault(engine.endpoint, { ...previous, mode: nextDark ? "dark" : "light" });
    pending.target = controller.get();
    if (writing) return;

    // 每次点按立即预览。写入期间只保留最后一次选择，旧回执不覆盖新预览。
    let saved = previous.mode;
    while (pending.target) {
      const target: Appearance = pending.target;
      try {
        const next = await engine.call<Settings>(
          "settings.update",
          { patch: { appearance: { mode: target.mode } } },
          { write: true },
        );
        saved = next.appearance.mode;
      } catch (cause) {
        if (controller.get() === target) {
          controller.setForVault(engine.endpoint, { ...target, mode: saved });
          feedback(cause instanceof Error ? cause.message : "无法保存明暗主题", "error");
        }
      }
      if (pending.target === target || pending.target.mode === saved) pending.target = null;
    }
    await qc.invalidateQueries({ queryKey: [engine.vaultId, "settings.get"] });
  }

  return <ThemeSwitch dark={dark} data-testid="theme-toggle" onChange={(next) => void toggle(next)} />;
}

/** Keep the footer, drawer and command palette on the same live plugin snapshot. */
export function ShellStatusScope({ ui, children }: { ui: StoreApi<UiState>; children: ReactNode }) {
  const plugins = useCapability<PluginStatus[]>("plugins.list", {});
  const gw = useCapability<{ mcp: { enabled: boolean } }>("gateway.get", {});
  const vault = useCapability<VaultMetadata>("vault.info", { view: "metadata" });
  const available =
    !plugins.isError && plugins.data?.some((plugin) => plugin.id === "mcp" && plugin.runtimeState === "active");
  const count = plugins.isError ? undefined : plugins.data?.filter((p) => p.runtimeState === "active").length;
  const enabled = gw.isError ? undefined : gw.data?.mcp.enabled;
  const readOnly = vault.data?.readOnly;
  const commands = useMemo<StatusCommand[]>(
    () => [
      {
        id: "engine-status",
        readOnly: !!readOnly,
        title: readOnly ? "引擎就绪 · 资料库只读" : "引擎就绪",
        run: () => void ui.getState().openModule("health", { onOpen: () => ui.getState().setSection("health", "all") }),
      },
      {
        id: "plugin-status",
        title: count === undefined ? "插件状态" : `${count} 个插件`,
        run: () => void ui.getState().openModule("plugins"),
      },
      {
        id: "mcp-status",
        quiet: available === true && enabled === false,
        title: `MCP ${enabled === undefined ? "状态未知" : enabled ? "已开启" : "已关闭"} · ${available ? "MCP 管理" : count === undefined ? "插件中心" : "管理插件未运行，前往插件中心"}`,
        run: () => void ui.getState().openModule(available ? "mcp" : "plugins"),
      },
      { id: "shortcuts", title: "快捷键", run: () => openSettings(ui, "shortcuts") },
    ],
    [ui, readOnly, count, enabled, available],
  );
  return <StatusCommandsContext.Provider value={commands}>{children}</StatusCommandsContext.Provider>;
}

const icons = { "engine-status": Activity, "plugin-status": Blocks, "mcp-status": Cable, shortcuts: Keyboard };
export function DrawerStatus({ select }: { select: (run: () => void) => void }) {
  const commands = useStatusCommands();
  return commands.map(({ id, title, run }) => {
    const Icon = icons[id];
    return (
      <ContentButton
        key={id}
        variant="navigation"
        data-shell-rail-item=""
        title={title}
        aria-label={title}
        onClick={() => select(run)}
      >
        <span className="shell-nav-icon" aria-hidden>
          <Icon />
        </span>
        <span className="shell-nav-label">{title}</span>
      </ContentButton>
    );
  });
}

export function ShellStatusBar({ ui }: { ui: StoreApi<UiState> }) {
  const commands = useStatusCommands();
  const plugins = commands.find((command) => command.id === "plugin-status");
  const mcp = commands.find((command) => command.id === "mcp-status");
  const shortcuts = commands.find((command) => command.id === "shortcuts");
  if (!plugins || !mcp || !shortcuts) return null;

  return (
    <>
      <div className="row">
        <ContentButton onClick={plugins.run}>{plugins.title}</ContentButton>
        <ContentButton
          aria-label={mcp.title}
          title={mcp.title}
          data-mcp-notice={!mcp.quiet || undefined}
          onClick={mcp.run}
        >
          <Cable size={14} aria-hidden />
          {!mcp.quiet && mcp.title}
        </ContentButton>
      </div>
      <div className="row">
        <ContentButton onClick={() => ui.getState().setPaletteOpen(true)}>
          <Command size={11} aria-hidden /> 命令面板
        </ContentButton>
        <ContentButton aria-label={shortcuts.title} title={shortcuts.title} onClick={shortcuts.run}>
          <Keyboard size={13} aria-hidden />
        </ContentButton>
      </div>
    </>
  );
}

export function ShellFooter({
  engineState,
  readOnly,
  children,
}: {
  engineState: keyof typeof ENGINE_TEXT;
  readOnly: boolean;
  children: ReactNode;
}) {
  const ready = engineState === "ready";
  const commands = useStatusCommands();
  const locked = ready && (readOnly || commands.some((command) => command.readOnly));
  return (
    <footer className="shell-status-bar" data-attention={!ready || locked || undefined}>
      <span className="shell-connection" title={ENGINE_TEXT[engineState]} data-ready={ready || undefined}>
        <span className="shell-status-dot" aria-hidden />
        <span role="status" data-testid="engine-state" className={ready ? "shell-visually-hidden" : undefined}>
          {ENGINE_TEXT[engineState]}
        </span>
      </span>
      {locked && <span role="status">资料库只读，无法保存更改</span>}
      {ready ? children : null}
    </footer>
  );
}

const ENGINE_TEXT = {
  ready: "引擎就绪",
  starting: "引擎启动中",
  stopped: "引擎已停止",
  crashed: "引擎已停止",
} as const;
