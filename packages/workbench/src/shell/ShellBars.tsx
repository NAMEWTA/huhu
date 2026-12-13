import { ContentButton } from "@huhu/ui/controls";
import type { PluginStatus } from "@huhu/contracts";
import { IconButton, appearanceController, useWorkbenchFeedback, type Mode, type ThemeId } from "@huhu/ui";
import { Command, Keyboard, Moon, Sun } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import type { StoreApi } from "zustand/vanilla";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { openSettings, type UiState } from "../state/ui-store.js";

interface Settings {
  appearance: { theme: ThemeId; mode: "light" | "dark" | "system" } & Record<string, unknown>;
}
const prefersDark = (): boolean => window.matchMedia?.("(prefers-color-scheme: dark)")?.matches === true;

function subscribeToMode(notify: () => void) {
  const query = window.matchMedia?.("(prefers-color-scheme: dark)");
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
}

/** 跟随系统时，切换按钮要反映此刻的实际明暗。 */
export function ThemeToggle() {
  const engine = useEngine();
  const qc = useQueryClient();
  const settings = useCapability<Settings>("settings.get", {});
  const feedback = useWorkbenchFeedback();
  const writing = useRef(false);
  const [preview, setPreview] = useState<Mode | null>(null);
  const mode = preview ?? settings.data?.appearance.mode ?? "system";
  const systemDark = useSyncExternalStore(subscribeToMode, prefersDark, () => false);
  const dark = mode === "dark" || (mode === "system" && systemDark);
  async function toggle() {
    if (writing.current) return;
    writing.current = true;
    const controller = appearanceController();
    const previous = controller.get();
    const nextMode = dark ? "light" : "dark";
    setPreview(nextMode);
    controller.setForVault(engine.endpoint, { ...previous, mode: nextMode });
    const optimistic = controller.get();
    try {
      const next = await engine.call<Settings>("settings.update", { patch: { appearance: { mode: nextMode } } }, { write: true });
      if (controller.get() === optimistic) controller.setForVault(engine.endpoint, next.appearance);
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "settings.get" });
    } catch (cause) {
      if (controller.get() === optimistic) controller.setForVault(engine.endpoint, previous);
      feedback(cause instanceof Error ? cause.message : "无法保存明暗主题", "error");
    } finally {
      writing.current = false;
      setPreview(null);
    }
  }
  return (
    <span className="shell-theme-toggle">
      <IconButton icon={dark ? Sun : Moon} label="切换明暗主题" data-testid="theme-toggle" disabled={preview !== null} onClick={() => void toggle()} />
    </span>
  );
}

/** 底部状态栏（原型 status-bar）：Vault 状态 / 插件数 / MCP 开关 / 命令面板 / 快捷键。 */
export function ShellStatusBar({ ui }: { ui: StoreApi<UiState> }) {
  const plugins = useCapability<PluginStatus[]>("plugins.list", {});
  const gw = useCapability<{ mcp: { enabled: boolean } }>("gateway.get", {});
  const open = (id: string) => ui.getState().openModule(id);
  const active = (plugins.data ?? []).filter((p) => p.runtimeState === "active").length;
  return (
    <>
      <div className="row">
        <ContentButton onClick={() => open("plugins")}>{plugins.data ? `${active} 个插件` : "插件状态"}</ContentButton>
        <ContentButton onClick={() => open("gateway")}>MCP {gw.data ? (gw.data.mcp.enabled ? "已开启" : "已关闭") : "状态未知"}</ContentButton>
      </div>
      <div className="row">
        <ContentButton onClick={() => ui.getState().setPaletteOpen(true)}>
          <Command size={11} aria-hidden /> 命令面板
        </ContentButton>
        <ContentButton aria-label="快捷键" onClick={() => openSettings(ui, "shortcuts")}>
          <Keyboard size={13} aria-hidden />
        </ContentButton>
      </div>
    </>
  );
}
