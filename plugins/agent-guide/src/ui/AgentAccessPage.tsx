import { Badge, Button, EmptyState, ReviewDiff, Segmented } from "@huhu/ui";
import { Copy, FileText, History, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useCapability, useEngine, useQueryClient } from "@huhu/workbench";

import type { FileStatus as Status, GuideStatusDto, GuideView } from "../shared/guide-state.js";

type ViewMode = "current" | "builtin" | "diff";

const LABEL: Record<Status, string> = { current: "已是最新", missing: "缺失", outdated: "可升级", conflict: "有冲突", preserved: "已保留", "needs-check": "待检查", error: "读写失败" };
const TONE: Record<Status, "success" | "neutral" | "warning" | "danger" | "blue"> = {
  current: "success",
  missing: "warning",
  outdated: "blue",
  conflict: "danger",
  preserved: "neutral",
  "needs-check": "warning",
  error: "danger",
};
const HINT: Record<Status, string> = {
  current: "文件与内置版本一致。",
  missing: "下次打开可写 Vault 时会补齐此文件。",
  outdated: "下次打开可写 Vault 时会备份此文件并升级。",
  conflict: "当前内容已保留。你可以查看差异并决定是否恢复内置版本。",
  preserved: "已按你的选择保留当前文件。",
  "needs-check": "文件由版本历史恢复，请检查后再决定。",
  error: "请查看技能下的错误信息，处理后重新检查。",
};

export function AgentAccessPage() {
  const engine = useEngine();
  const qc = useQueryClient();
  const status = useCapability<GuideStatusDto>("guide.status", {});
  const backups = useCapability<{ id: string; files: string[] }[]>("guide.backups.list", {});
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>("diff");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ path: string } | { skill: string } | null>(null);
  const file = selected ?? status.data?.files[0]?.path ?? null;
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("guide.") });

  async function act(cap: string, input: unknown, done: string): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      await engine.call(cap, input, { write: true });
      await refresh();
      setNotice(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  if (status.isError) {
    return (
      <div data-testid="settings-agent-access" role="alert" className="hu-field-error">
        {status.error instanceof Error ? status.error.message : String(status.error)}
      </div>
    );
  }
  const s = status.data;
  if (!s) return <p>加载中…</p>;
  const info = s.files.find((f) => f.path === file);
  const skill = s.skills.find((item) => file?.startsWith(item.directory + "/"));
  const wholeSkill = skill && (!skill.owned || s.files.filter((f) => f.path.startsWith(skill.directory + "/")).every((f) => f.status === "missing"));
  return (
    <div data-testid="settings-agent-access">
      <section className="hu-settings-section hu-card">
        <div className="row">
          <div className="hu-flex-fill">
            <h2>让 Agent 使用这个 Vault</h2>
            <p className="hu-hint-text">
              Huhu 将自带技能安装到当前 Vault 的 <code>.agents/skills/</code>。在此目录打开新的 Codex 会话即可使用。
            </p>
          </div>
          <Badge tone={TONE[s.overall]}>{LABEL[s.overall]}</Badge>
        </div>
        <div className="small muted" data-testid="guide-meta">
          内置版本 {s.version}
          {s.readOnly ? " · 只读 Vault，不会写入" : ""}
        </div>
        {error ? (
          <div role="alert" className="hu-callout danger">
            <p>{error}</p>
          </div>
        ) : null}
        {notice ? (
          <div role="status" className="hu-callout">
            <p>{notice}</p>
          </div>
        ) : null}
      </section>

      <section className="hu-settings-section hu-card">
        <h2>
          <FileText size={16} aria-hidden /> 指南文件
        </h2>
        <div className="hu-stack">
          {s.skills.map((item) => (
            <fieldset key={item.name} className="hu-card hu-stack">
              <legend>{item.title}</legend>
              <p className="hu-hint-text">{item.description}</p>
              <div className="row">
                <code>{item.directory}/</code>
                <Badge tone={TONE[item.status]}>{LABEL[item.status]}</Badge>
              </div>
              {item.error ? (
                <p role="alert" className="hu-field-error">
                  {item.error}
                </p>
              ) : null}
              {item.collision ? <p className="hu-hint-text">此 Vault 已有同名目录。选择「备份并安装完整技能」后，Huhu 将接管清单内的文件，保留目录里的其他内容。</p> : null}
              {s.files
                .filter((f) => f.path.startsWith(item.directory + "/"))
                .map((f) => (
                  <div key={f.path} className="row" data-testid="guide-file" data-path={f.path} data-status={f.status}>
                    <button type="button" className={`hu-btn${f.path === file ? " hu-btn-primary" : ""}`} aria-pressed={f.path === file} onClick={() => setSelected(f.path)}>
                      {f.path.slice(item.directory.length + 1)}
                    </button>
                    <Badge tone={TONE[f.status]}>{LABEL[f.status]}</Badge>
                  </div>
                ))}
            </fieldset>
          ))}
        </div>
        {info ? <p className="hu-hint-text">{HINT[info.status]}</p> : null}
        {file ? (
          <>
            <div className="row">
              <Segmented<ViewMode>
                label="查看方式"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "current", label: "当前" },
                  { value: "builtin", label: "内置" },
                  { value: "diff", label: "差异" },
                ]}
              />
              <span className="hu-flex-fill" />
              <Button icon={Copy} onClick={() => void navigator.clipboard.writeText(file)}>
                复制路径
              </Button>
            </div>
            <GuideFileView file={file} mode={mode} />
          </>
        ) : null}
        {s.readOnly ? null : (
          <div className="row">
            <Button data-testid="guide-check" onClick={() => void act("guide.check", {}, "已重新检查")}>
              检查
            </Button>
            <Button data-testid="guide-preserve" disabled={!info?.contentVersion || (info.status !== "conflict" && info.status !== "needs-check")} onClick={() => void act("guide.preserve", { path: file }, "已保留当前文件")}>
              保留当前文件
            </Button>
            <Button
              variant="primary"
              data-testid="guide-restore"
              disabled={!info || !skill || (info.status === "current" && !wholeSkill) || !!info.error}
              onClick={() => file && skill && setConfirm(wholeSkill ? { skill: skill.name } : { path: file })}
            >
              {wholeSkill ? "备份并安装完整技能" : "备份并恢复内置版本"}
            </Button>
          </div>
        )}
        {confirm ? (
          <div className="hu-callout" role="alertdialog" aria-label="确认恢复内置版本">
            <p>
              将恢复 <code>{"skill" in confirm ? confirm.skill : confirm.path}</code>。已有的目标文件会先备份到 <code>.huhu/guide/backups/</code>。
            </p>
            <div className="row">
              <Button
                variant="primary"
                data-testid="guide-restore-confirm"
                onClick={() => {
                  const target = confirm;
                  setConfirm(null);
                  void act("guide.restoreBuiltin", target, "已恢复内置版本");
                }}
              >
                确认恢复
              </Button>
              <Button onClick={() => setConfirm(null)}>取消</Button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="hu-settings-section hu-card">
        <h2>
          <History size={16} aria-hidden /> 备份
        </h2>
        {(backups.data ?? []).length === 0 ? (
          <EmptyState icon={ShieldCheck} title="还没有备份" hint="覆盖指南文件之前，HUHU 会先把当前文件备份在这里。" />
        ) : (
          <div className="hu-stack">
            {(backups.data ?? []).map((b) => (
              <div key={b.id} className="row" data-testid="guide-backup">
                <code className="hu-flex-fill">{b.id}</code>
                <span className="small muted">{b.files.length} 个文件</span>
                {s.readOnly ? null : <Button onClick={() => void act("guide.backups.restore", { id: b.id }, "已恢复这份备份")}>恢复这份备份</Button>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function GuideFileView({ file, mode }: { file: string; mode: ViewMode }) {
  const view = useCapability<GuideView>("guide.view", { path: file });
  if (view.isError)
    return (
      <p role="alert" className="hu-field-error">
        {view.error instanceof Error ? view.error.message : String(view.error)}
      </p>
    );
  if (!view.data) return <p>加载中…</p>;
  if (view.data.error)
    return (
      <p role="alert" className="hu-field-error">
        {view.data.error}
      </p>
    );
  if (view.data.binary) return <p className="hu-hint-text">二进制资源，按原始文件备份和恢复。</p>;
  if (mode === "diff") return <ReviewDiff before={view.data.current ?? ""} after={view.data.builtin ?? ""} path={view.data.path} />;
  return (
    <pre className="code-block" data-testid="guide-text">
      {(mode === "current" ? view.data.current : view.data.builtin) ?? "（文件不存在）"}
    </pre>
  );
}
