import { ContentButton } from "@huhu/ui/controls";
import type { PluginStatus, Settings } from "@huhu/contracts";
import { ThemeSwitch, appearanceController, useResolvedMode, useWorkbenchFeedback, type Appearance } from "@huhu/ui";
import { Command, Keyboard } from "lucide-react";
import { useMemo } from "react";
import type { StoreApi } from "zustand/vanilla";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { openSettings, type UiState } from "../state/ui-store.js";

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

/** 底部状态栏（原型 status-bar）：Vault 状态 / 插件数 / MCP 开关 / 命令面板 / 快捷键。 */
export function ShellStatusBar({ ui }: { ui: StoreApi<UiState> }) {
  const plugins = useCapability<PluginStatus[]>("plugins.list", {});
  const gw = useCapability<{ mcp: { enabled: boolean } }>("gateway.get", {});
  const open = (id: string) => ui.getState().openModule(id);
  const mcpAvailable = plugins.data?.some((plugin) => plugin.id === "mcp" && plugin.runtimeState === "active");
  const active = (plugins.data ?? []).filter((p) => p.runtimeState === "active").length;
  return (
    <>
      <div className="row">
        <ContentButton onClick={() => open("plugins")}>{plugins.data ? `${active} 个插件` : "插件状态"}</ContentButton>
        <ContentButton
          title={mcpAvailable ? "MCP 管理" : "在插件中心查看 MCP 管理"}
          onClick={() => open(mcpAvailable ? "mcp" : "plugins")}
        >
          MCP {gw.data ? (gw.data.mcp.enabled ? "已开启" : "已关闭") : "状态未知"}
        </ContentButton>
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
