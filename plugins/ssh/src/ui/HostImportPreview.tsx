import type { z } from "zod";
import type { hostImportConfirmDescriptor, hostImportPreviewDescriptor } from "../engine/import/capability.js";
import type { HostImportFormat, ImportLocation } from "../shared/host-import.js";

export type Preview = z.output<typeof hostImportPreviewDescriptor.output>;
type Row = Preview["rows"][number];
type ImportIssue = Preview["issues"][number];
export type Confirmation = z.output<typeof hostImportConfirmDescriptor.input>;

export const formatLabels: Record<HostImportFormat, string> = {
  openssh: "OpenSSH",
  putty: "PuTTY",
  xshell: "Xshell",
  mobaxterm: "MobaXterm",
  windterm: "WindTerm",
  electerm: "Electerm",
  netcatty: "Netcatty",
  securecrt: "SecureCRT",
};

const issueLabels: Record<ImportIssue["code"], string> = {
  "unrecognized-format": "文件与所选格式不匹配",
  "unsupported-variant": "此文件变体暂不支持",
  "invalid-encoding": "无法按所选编码读取文件",
  "input-limit": "文件大小或记录数超出导入上限",
  "malformed-record": "记录格式有误",
  "unsupported-protocol": "此记录使用不支持的协议",
  "missing-host": "缺少主机地址",
  "missing-user": "缺少用户名",
  "invalid-host": "主机地址无效",
  "invalid-user": "用户名无效",
  "invalid-port": "端口无效",
  "invalid-setting": "连接设置无效",
  "command-ignored": "命令字段已忽略",
  "credential-reconfigure": "认证资料需要重新配置",
  "encrypted-credential": "无法恢复加密口令",
  "unsupported-field": "字段暂不支持",
  "unresolved-route": "跳板路径需要重新配置",
  "unresolved-directive": "指令需要手动复核",
  "invalid-group": "分组无效",
};

export const locationLabel = ({ kind, index }: ImportLocation) =>
  kind === "line" ? `第 ${index} 行` : `记录 ${index}`;
export const existingEndpoint = (row: Row) =>
  row.conflicts?.some(({ kind, field }) => kind === "existing" && field === "endpoint");

export function ImportIssues({ issues, showLocation = false }: { issues: ImportIssue[]; showLocation?: boolean }) {
  if (issues.length === 0) return null;
  return (
    <ul className="ssh-import-details">
      {issues.map(({ code, field, location }, index) => (
        <li key={index}>
          {showLocation && location ? `${locationLabel(location)} · ` : ""}
          {issueLabels[code]}
          {field ? `（${field}）` : ""}
        </li>
      ))}
    </ul>
  );
}

export function selectedRows(
  preview: Preview,
  picked: ReadonlySet<number>,
  renames: ReadonlyMap<number, string>,
): Confirmation["selected"] {
  const selected: Confirmation["selected"] = [];
  const endpoints = new Map<string, number>();
  const names = new Set<string>();
  for (const row of preview.rows) {
    if (!picked.has(row.index) || !row.profile || existingEndpoint(row)) continue;
    const renameTo = renames.get(row.index)?.trim();
    const { name, host, port, user } = row.profile;
    const label = locationLabel(row.location);
    const nameKey = (renameTo || name).toLowerCase();
    const endpointKey = JSON.stringify([host.toLowerCase(), port, user]);
    const sameEndpoint = endpoints.get(endpointKey);
    if (sameEndpoint !== undefined) throw new Error(`${label}与所选条目 #${sameEndpoint} 的端点相同，请跳过其中一项。`);
    if (renameTo && /[\p{Cc}\p{Cf}]/u.test(renameTo)) throw new Error(`${label}的新名称包含无效字符。`);
    if (
      names.has(nameKey) ||
      (nameKey === name.toLowerCase() &&
        row.conflicts?.some(({ kind, field }) => kind === "existing" && field === "name"))
    ) {
      throw new Error(`${label}的主机名称重复，请更名或跳过。`);
    }
    names.add(nameKey);
    endpoints.set(endpointKey, row.index);
    selected.push({ index: row.index, ...(renameTo && { renameTo }) });
  }
  return selected;
}
