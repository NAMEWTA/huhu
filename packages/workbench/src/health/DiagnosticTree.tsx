import { Badge, Button, IconButton } from "@huhu/ui";
import { StatusBranch, StatusTree } from "@huhu/ui/status-tree";
import { ArrowUpRight, HeartPulse } from "lucide-react";
import { tHome } from "../i18n/zh-CN.js";
import "./health.css";

export interface CheckAction {
  label: string;
  target: string;
  section?: string;
  capability?: string;
}

interface Check {
  id: string;
  title: string;
  status: "ok" | "warning" | "error";
  detail: string;
  action?: CheckAction;
}

export interface Run {
  overall: Check["status"];
  checks: Check[];
}

export type Diagnosis =
  | { state: "idle" | "running" | "cancelled" }
  | { state: "failed"; message: string }
  | { state: "done"; result: Run };

const storage = { label: "数据与存储", target: "settings", section: "data" };
const destinations: Record<string, CheckAction> = {
  plugins: { label: "插件中心", target: "plugins" },
  files: storage,
  index: storage,
  watcher: storage,
  readonly: { label: "当前资料库", target: "settings", section: "vault" },
  herdr: { label: "HomeCLI", target: "homecli" },
  safe: { label: "保险箱", target: "safe" },
};
const initial = [
  { id: "plugins", title: "插件" },
  { id: "files", title: "文件" },
  { id: "index", title: "索引" },
  { id: "watcher", title: "文件监听" },
  { id: "herdr", title: "HomeCLI" },
  { id: "safe", title: "保险箱" },
];
const tones = { ok: "success", warning: "warning", error: "danger" } as const;
const labels = { ok: "正常", warning: "需留意", error: "需处理" };
const homeLabel = (value: string) => value.replaceAll("Herdr Core", "HomeCLI").replace("重启 Core", "重启 HomeCLI");

// 引擎把按需启动、未初设和正常锁定也视作健康。保留具体状态，不能把它们画成已连接或已解锁。
function presentation(check: Check) {
  if (check.status === "error") return "error";
  if (/^(连接中断|连接失败|已断开|断连)/.test(check.detail)) return "error";
  if (check.status === "warning") return "warning";
  if (/^(未运行|未连接|已锁定|尚未设置|仅演示)/.test(check.detail)) return "info";
  return "ok";
}

export function DiagnosticTree({
  diagnosis,
  confirming,
  failed,
  busy,
  onAction,
  onCancel,
}: {
  diagnosis: Diagnosis;
  confirming: string | null;
  failed: string | null;
  busy: string | null;
  onAction(action: CheckAction): void;
  onCancel(): void;
}) {
  const { state } = diagnosis;
  const running = state === "running";
  const result = diagnosis.state === "done" ? diagnosis.result : null;
  const overall = result?.overall;
  const heading = overall
    ? overall === "ok"
      ? "资料库状态良好"
      : tHome.health.overall[overall]
    : running
      ? "正在检查资料库…"
      : state === "cancelled"
        ? "已取消"
        : state === "failed"
          ? "诊断没有运行成功"
          : "尚未检查";
  const summary =
    diagnosis.state === "failed"
      ? `${diagnosis.message} 请重试运行诊断。`
      : running
        ? "正在读取诊断结果…"
        : result
          ? "检查已完成。"
          : state === "cancelled"
            ? "检查已取消，之前的结果不再有效。"
            : "运行后在这里查看各项状态。";
  const rows: (Pick<Check, "id" | "title"> | Check)[] = result?.checks ?? initial;
  return (
    <section className="shell-diagnostic-tree" data-phase={state} aria-label="运行诊断">
      <header>
        <span className="shell-diagnostic-symbol">
          <HeartPulse size={20} aria-hidden />
        </span>
        <div role="status" aria-atomic="true">
          <h2 data-testid="health-overall">{heading}</h2>
          <p>{summary}</p>
        </div>
        <Badge tone={overall ? tones[overall] : state === "failed" ? "danger" : "neutral"}>
          {overall
            ? labels[overall]
            : running
              ? "检查中"
              : state === "failed"
                ? "检查失败"
                : state === "cancelled"
                  ? "已取消"
                  : "未检查"}
        </Badge>
      </header>
      <StatusTree busy={running} complete={!!result}>
        {rows.map((row, index) => {
          const check = "status" in row ? row : null;
          const kind = check ? presentation(check) : running ? "running" : "unchecked";
          const action = check && (check.action ?? destinations[row.id]);
          const detail = check
            ? homeLabel(check.detail)
            : running
              ? "检查中"
              : state === "cancelled"
                ? "已取消"
                : state === "failed"
                  ? "无结果"
                  : "未检查";
          const title = row.id === "herdr" ? "HomeCLI" : row.title;
          return (
            <StatusBranch
              key={row.id}
              index={index}
              data-testid="health-check"
              data-check={row.id}
              data-status={check?.status ?? kind}
              result={kind}
              title={title}
              detail={detail}
              waitingLabel="等待读取诊断结果"
              action={
                action &&
                !action.capability && (
                  <IconButton
                    icon={ArrowUpRight}
                    label={`${title} · 前往${homeLabel(action.label)}`}
                    controlSize="compact"
                    disabled={!!busy}
                    onClick={() => onAction(action)}
                  />
                )
              }
              recovery={
                action?.capability && (
                  <>
                    <Button
                      variant="ghost"
                      controlSize="compact"
                      loading={busy === action.capability}
                      disabled={!!busy}
                      onClick={() => onAction(action)}
                    >
                      {confirming === action.capability
                        ? "确认重启（会中断运行中的终端）"
                        : failed === action.capability
                          ? "重试恢复"
                          : homeLabel(action.label)}
                    </Button>
                    {confirming === action.capability && (
                      <Button controlSize="compact" onClick={onCancel}>
                        取消
                      </Button>
                    )}
                  </>
                )
              }
            />
          );
        })}
      </StatusTree>
      <footer>导出时会重新读取版本、模块状态、检查结果与事件记录，不包含凭据值或笔记正文。</footer>
    </section>
  );
}
