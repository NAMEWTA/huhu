import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Badge, Button, EmptyState } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { useWorkbenchTimeZone, useCapability } from "@huhu/workbench";
import { History } from "lucide-react";

interface AuditRow {
  at: string;
  action: string;
  subject: string;
  result: string;
}

const ACTION_TEXT: Record<string, string> = {
  setup: "创建保险箱",
  unlock: "解锁成功",
  "unlock-failed": "解锁失败",
  lock: "锁定",
  reveal: "查看秘密值",
  "reveal-account": "显示账号密码",
  "create-entry": "新建条目",
  "update-entry": "编辑条目",
  "create-account": "新增账号",
  "update-account": "编辑账号",
  "delete-account": "删除账号",
  "delete-entry": "删除条目",
  "create-tag": "新建标签",
  "update-tag": "编辑标签",
  "delete-tag": "删除标签",
  copy: "复制",
  use: "引用",
  "use-denied": "引用被拒绝",
  update: "保存凭据",
  delete: "删除凭据",
  "change-password": "修改主密码",
};

export function SafeAudit() {
  const { zone } = useWorkbenchTimeZone();
  const rows = useCapability<AuditRow[]>("safe.audit.list", { limit: 200 });
  return (
    <section className="hu-panel-frame" data-testid="safe-audit">
      <div className="safe-panel-head safe-audit-head">
        <h2>凭据访问记录</h2>
      </div>
      {rows.error ? (
        <p role="alert">
          无法读取访问记录。<Button onClick={() => void rows.refetch()}>重试</Button>
        </p>
      ) : rows.isPending ? (
        <p role="status">正在读取访问记录…</p>
      ) : (rows.data ?? []).length ? (
        <DataTable
          label="凭据访问记录"
          rows={(rows.data ?? []).map((a, i) => ({ ...a, key: `${a.at}-${i}` }))}
          rowKey={(a) => a.key}
          rowTestId="safe-audit-row"
          columns={[
            {
              id: "at",
              header: "时间",
              width: 170,
              format: "mono",
              cell: (a) => (
                <time className="safe-time" dateTime={a.at}>
                  {formatVaultInstant(a.at, zone, { seconds: true })}
                </time>
              ),
            },
            { id: "action", header: "动作", width: 140, cell: (a) => ACTION_TEXT[a.action] ?? a.action },
            { id: "subject", header: "主体", width: 160, cell: (a) => a.subject },
            {
              id: "result",
              header: "结果",
              width: 100,
              cell: (a) => (
                <Badge tone={a.result === "ok" ? "success" : "danger"}>
                  {a.result === "ok" ? "成功" : a.result === "denied" ? "被拒绝" : "失败"}
                </Badge>
              ),
            },
          ]}
        />
      ) : (
        <EmptyState icon={History} title="暂无访问记录" hint="解锁、查看、复制等操作都会记录，不记录秘密内容。" />
      )}
    </section>
  );
}
