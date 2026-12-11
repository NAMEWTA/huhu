import { ContentButton } from "@huhu/ui/controls";
import { Button, IconButton } from "@huhu/ui";
import { AlertCircle, BookOpen, ChevronRight, Compass, FileText, Folder, FolderOpen, HardDrive, Plus, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "../shell/BrandMark.js";
import { WindowTitleBar } from "../shell/WindowTitleBar.js";
import { host, type VaultHostState, type VaultOpenResult } from "../settings/host.js";
import { WorkbenchTourDialog } from "./WorkbenchTourDialog.js";
import "./launch.css";

/**
 * 启动页（未打开 Vault）：原型 vault.jsx 的结构——品牌区 + 打开卡片。
 * 目录选择与 Engine 的启停都在 Main 里完成；这里只发起并显示结果（失败原因 + 重新选择 / 只读打开）。
 */
export function LaunchPage({ state, onOpened }: { state: VaultHostState; onOpened(vault: VaultHostState): void }) {
  const h = host();
  const [busy, setBusy] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const tourButtonRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<{ message: string; code: string; target: string } | null>(state.error ? { message: state.error, code: "INTERNAL", target: "" } : null);
  useEffect(() =>
    h?.appMenu?.onAction((action) => {
      if (busy || action.kind !== "vault") return;
      void openFolder();
    }),
  );
  if (!h) return <p>需要在桌面应用里使用。</p>;

  async function run(label: string, target: string | null, go: (t: string) => Promise<VaultOpenResult>): Promise<void> {
    if (!target) return;
    setError(null);
    try {
      const r = await go(target);
      if (r.ok) onOpened(await vault.state());
      else setError({ message: r.message, code: r.code, target });
    } catch (e) {
      setError({ message: `${label}失败：${e instanceof Error ? e.message : String(e)}`, code: "INTERNAL", target });
    }
  }
  const vault = h.vault;
  // 原生对话框打开期间也算忙碌，避免连点弹出两个对话框
  const guarded = (f: () => Promise<void>) => async () => {
    if (busy) return;
    setBusy(true);
    try {
      await f();
    } finally {
      setBusy(false);
    }
  };
  const openFolder = guarded(async () => run("打开", await h.pickOpenPath("directory"), (t) => vault.open(t, { kind: "open" })));
  const openDemo = guarded(async () => run("打开示例", await h.pickOpenPath("directory"), (t) => vault.openDemo(t)));
  const newBlank = guarded(async () => run("新建", await h.pickOpenPath("directory"), (t) => vault.open(t, { kind: "new" })));
  const importPkg = guarded(async () => {
    const zip = await h.pickOpenPath("zip");
    if (!zip) return;
    await run("导入", await h.pickOpenPath("directory"), (t) => vault.importPackage(zip, t));
  });
  const openRecent = (p: string) => guarded(() => run("打开", p, (t) => vault.open(t, { kind: "open" })))();
  const openReadOnly = (target: string) => guarded(() => run("只读打开", target, (t) => vault.open(t, { kind: "open", readOnly: true })))();

  return (
    <div className="shell-vault-launch" data-testid="vault-launch">
      <WindowTitleBar />
      <main className="shell-vault-launch-main">
        <aside className="shell-vault-launch-intro">
          <div className="shell-vault-illustration">
            <BrandLogo />
            <div>
              <span>你的文件</span>
              <span>始终属于你</span>
            </div>
          </div>
          <h1>
            打开文件夹。
            <br />
            进入你的工作台。
          </h1>
          <p>资料库存放在你选择的文件夹。笔记、任务和档案使用 Markdown，设置使用 JSON。</p>
          <div className="shell-vault-intro-points">
            <div>
              <FileText size={15} aria-hidden />
              <span>笔记保留在普通文件目录中</span>
            </div>
            <div>
              <HardDrive size={15} aria-hidden />
              <span>领域数据与设置统一位于 .huhu/</span>
            </div>
            <div>
              <BookOpen size={15} aria-hidden />
              <span>索引随时可从文件重建</span>
            </div>
          </div>
          <div className="shell-vault-local-note">
            <span className="shell-status-dot" />
            <span>
              当前为桌面文件模式
              <br />
              <small>内容直接保存到所选资料库。</small>
            </span>
          </div>
        </aside>
        <section className="shell-vault-launch-card">
          <div className="shell-vault-card-heading">
            <div>
              <h2>打开资料库</h2>
              {state.recent.length ? <p>最近打开</p> : null}
            </div>
            <FolderOpen size={20} aria-hidden />
          </div>
          <div className="shell-vault-recents">
            {state.recent.map((r) => (
              <div className="hu-vault-recent" key={r.path}>
                <ContentButton variant="property" data-testid="vault-recent" disabled={busy} onClick={() => void openRecent(r.path)}>
                  <span className="shell-vault-file-icon">
                    <Folder size={19} aria-hidden />
                  </span>
                  <span className="shell-launch-recent-title">
                    <strong>{r.name}</strong>
                    <small>{r.path}</small>
                  </span>
                  <ChevronRight className="shell-launch-recent-chevron" size={15} aria-hidden />
                </ContentButton>
              </div>
            ))}
          </div>
          <div className="hu-vault-launch-actions">
            <Button variant="primary" icon={FolderOpen} disabled={busy} data-testid="vault-open" onClick={() => void openFolder()}>
              {busy ? "正在读取…" : "打开资料库文件夹"}
            </Button>
            <Button icon={BookOpen} disabled={busy} data-testid="vault-demo" onClick={() => void openDemo()}>
              打开示例资料库
            </Button>
            <div className="hu-vault-secondary-actions">
              <Button icon={Plus} disabled={busy} data-testid="vault-new" onClick={() => void newBlank()}>
                新建空白资料库
              </Button>
              <Button icon={Upload} disabled={busy} data-testid="vault-import" onClick={() => void importPkg()}>
                导入数据包
              </Button>
            </div>
            <span className="shell-vault-launch-tour">
              <Button ref={tourButtonRef} variant="ghost" icon={Compass} disabled={busy} data-testid="vault-tour" onClick={() => setTourOpen(true)}>
                工作台导览
              </Button>
            </span>
          </div>
          <p className="shell-vault-privacy">
            最近记录仅留在本次运行。关闭应用后不保存目录列表。
            <br />
            新建、导入和示例会在非空目录下创建子目录。
          </p>
          {error ? (
            <div className="hu-callout danger shell-vault-launch-error" role="alert" data-testid="vault-error">
              <AlertCircle size={16} aria-hidden />
              <div>
                {error.message}
                <div className="row">
                  <ContentButton variant="link" onClick={() => void openFolder()}>
                    重新选择目录
                  </ContentButton>
                  {error.code === "READ_ONLY_VAULT" && error.target ? (
                    <ContentButton variant="link" data-testid="vault-readonly" onClick={() => void openReadOnly(error.target)}>
                      以只读方式打开
                    </ContentButton>
                  ) : null}
                  <IconButton icon={X} label="关闭提示" onClick={() => setError(null)} />
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </main>
      <WorkbenchTourDialog open={tourOpen} returnFocusRef={tourButtonRef} onClose={() => setTourOpen(false)} />
      <footer className="shell-vault-launch-footer">
        <span>huhu · 插件优先的个人工作台</span>
      </footer>
    </div>
  );
}
