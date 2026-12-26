import type { PluginStatus } from "@huhu/contracts";
import { Button, EmptyState } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { PackageOpen } from "lucide-react";
import { reasonText, RuntimeBadge, stateLabel } from "./PluginCenterStatus.js";

type Props = {
  activeSection: "runtime" | "permissions";
  title: string;
  origin: PluginStatus["origin"];
  visible: PluginStatus[];
  titleOf(id: string): string;
  onOpen(id: string): void;
};

export function PluginCenterRuntimeTable({ activeSection, title, origin, visible, titleOf, onOpen }: Props) {
  return (
    <section className="hu-card shell-plugin-center-card">
      <p role="status">
        {origin === "builtin" ? "内置功能" : "外部扩展"} · 匹配 {visible.length} 项 · 已选启用{" "}
        {visible.filter((p) => p.desiredEnabled).length} 项 · 运行中{" "}
        {visible.filter((p) => p.runtimeState === "active").length} 项
      </p>
      <DataTable
        label={title}
        empty={<EmptyState icon={PackageOpen} title="没有匹配的插件" />}
        rows={visible}
        rowKey={(p) => p.id}
        columns={[
          {
            id: "title",
            header: "插件",
            width: 180,
            cell: (p) => <Button onClick={() => onOpen(p.id)}>{p.title}</Button>,
          },
          {
            id: "selection",
            header: "当前资料库",
            width: 165,
            cell: (p) =>
              `${p.desiredEnabled ? "已启用" : "已停用"} · ${p.selectionSource === "user" ? "用户选择" : "默认"}`,
          },
          { id: "state", header: "运行状态", width: 140, cell: (p) => <RuntimeBadge plugin={p} /> },
          {
            id: "description",
            header: activeSection === "permissions" ? "权限与所需插件" : "运行原因",
            width: 300,
            cell: (p) =>
              activeSection === "permissions" ? (
                <div className="shell-plugin-requirements">
                  <span>依赖 {p.dependsOn.map(titleOf).join("、") || "无"}</span>
                  {p.permissions.length ? (
                    p.permissions.map((name) => <code key={name}>{name}</code>)
                  ) : (
                    <span>{p.origin === "external" ? "无需权限" : "内置清单"}</span>
                  )}
                </div>
              ) : p.reasonCode ? (
                reasonText[p.reasonCode]
              ) : (
                stateLabel(p)
              ),
          },
        ]}
      />
    </section>
  );
}
