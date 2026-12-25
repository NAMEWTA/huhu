import type { PluginReasonCode, PluginStatus } from "@huhu/contracts";
import { Badge } from "@huhu/ui";
import { t } from "../i18n/zh-CN.js";

export const reasonText: Record<PluginReasonCode, string> = {
  "plugin-disabled": "已按当前选择停用。",
  "dependency-disabled": "所需依赖尚未运行。",
  "missing-dependency": "所需依赖未安装。",
  "read-only": "只读资料库无法启动外部扩展。",
  "hash-mismatch": "当前包内容已更改，请核对摘要与权限。",
  untrusted: "当前设备尚未信任这个包。",
  "cleanup-unconfirmed": "插件已停止接收新请求，仍在等待后台资源释放。",
  "activation-failed": "启动失败，启用设置已保存。",
  "awaiting-activation": "首次使用此插件功能时启动。",
  "invalid-manifest": "扩展清单无法识别。",
};

export function stateLabel(plugin: PluginStatus) {
  if (plugin.reasonCode === "awaiting-activation") return "等待按需激活";
  if (plugin.reasonCode === "plugin-disabled") return "已停用";
  return t.plugins.states[plugin.runtimeState];
}

export function RuntimeBadge({ plugin }: { plugin: PluginStatus }) {
  return (
    <Badge
      tone={plugin.runtimeState === "active" ? "success" : plugin.runtimeState === "failed" ? "danger" : "neutral"}
    >
      {stateLabel(plugin)}
    </Badge>
  );
}
