import { ContentButton } from "@huhu/ui/controls";
import { Button, IconButton } from "@huhu/ui";
import { AlertCircle, BookOpen, ChevronRight, Compass, Folder, FolderOpen, FolderPlus, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "../shell/BrandMark.js";
import { WindowTitleBar } from "../shell/WindowTitleBar.js";
import { host, type VaultHostState, type VaultOpenResult } from "../settings/host.js";
import { WorkbenchTourDialog } from "./WorkbenchTourDialog.js";
import "./launch.css";

/** 目录选择和引擎启停由桌面宿主负责。 */
export function LaunchPage({ state, onOpened }: { state: VaultHostState; onOpened(vault: VaultHostState): void }) {
  const h = host();
  const opening = useRef(false);
  const [busy, setBusy] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const tourButtonRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<{ message: string; code: string; target: string } | null>(
    state.error ? { message: state.error, code: "INTERNAL", target: "" } : null,
  );
  useEffect(() =>
    h?.appMenu?.onAction((action) => {
      if (tourOpen || action.kind !== "vault") return;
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
    if (opening.current || tourOpen) return;
    opening.current = true;
    setBusy(true);
    try {
      await f();
    } catch (cause) {
      setError({ message: cause instanceof Error ? cause.message : String(cause), code: "INTERNAL", target: "" });
    } finally {
      opening.current = false;
      setBusy(false);
    }
  };
  const openFolder = guarded(async () =>
    run("打开", await h.pickOpenPath("directory"), (t) => vault.open(t, { kind: "open" })),
  );
  const openDemo = guarded(async () => run("打开示例", await h.pickOpenPath("directory"), (t) => vault.openDemo(t)));
  const newBlank = guarded(async () =>
    run("新建", await h.pickOpenPath("directory"), (t) => vault.open(t, { kind: "new" })),
  );
  const importPkg = guarded(async () => {
    const zip = await h.pickOpenPath("zip");
    if (!zip) return;
    await run("导入", await h.pickOpenPath("directory"), (t) => vault.importPackage(zip, t));
  });
  const openRecent = (p: string) => guarded(() => run("打开", p, (t) => vault.open(t, { kind: "open" })))();
  const openReadOnly = (target: string) =>
    guarded(() => run("只读打开", target, (t) => vault.open(t, { kind: "open", readOnly: true })))();

  return (
    <div className="shell-vault-launch" data-testid="vault-launch">
      <WindowTitleBar
        actions={
          <>
            <Button
              variant="ghost"
              icon={BookOpen}
              disabled={busy}
              data-testid="vault-demo"
              onClick={() => void openDemo()}
            >
              打开示例资料库
            </Button>
            <Button
              ref={tourButtonRef}
              variant="ghost"
              icon={Compass}
              disabled={busy}
              data-testid="vault-tour"
              onClick={() => setTourOpen(true)}
            >
              工作台导览
            </Button>
          </>
        }
      />
      <main className="shell-vault-launch-main">
        <div className="shell-vault-launch-card">
          <section>
            <div className="shell-launch-brand">
              <BrandMark className="shell-brand-mark" />
              <h1>huhu</h1>
            </div>
            <h2>打开资料库</h2>
            <p>笔记、任务和工作空间保存在你选择的文件夹里。新建、导入和示例会在非空目录下创建子目录。</p>
            <Button
              variant="primary"
              icon={FolderOpen}
              disabled={busy}
              data-testid="vault-open"
              onClick={() => void openFolder()}
            >
              {busy ? "正在读取…" : "打开资料库文件夹"}
            </Button>
            <Button icon={FolderPlus} disabled={busy} data-testid="vault-new" onClick={() => void newBlank()}>
              新建空白资料库
            </Button>
            <Button
              variant="ghost"
              icon={Upload}
              disabled={busy}
              data-testid="vault-import"
              onClick={() => void importPkg()}
            >
              导入数据包
            </Button>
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
                      <ContentButton
                        variant="link"
                        data-testid="vault-readonly"
                        onClick={() => void openReadOnly(error.target)}
                      >
                        以只读方式打开
                      </ContentButton>
                    ) : null}
                    <IconButton icon={X} label="关闭提示" onClick={() => setError(null)} />
                  </div>
                </div>
              </div>
            ) : null}
          </section>
          <section>
            <h2>最近打开</h2>
            {state.recent.length === 0 && <p>还没有打开过资料库。</p>}
            {state.recent.map(({ path, name }) => (
              <ContentButton
                key={path}
                variant="property"
                data-testid="vault-recent"
                title={path}
                disabled={busy}
                onClick={() => void openRecent(path)}
              >
                <Folder size={18} aria-hidden />
                <span className="shell-launch-recent-title">
                  <strong>{name}</strong>
                  <small>{path}</small>
                </span>
                <ChevronRight size={15} aria-hidden />
              </ContentButton>
            ))}
            <small>下次启动时自动打开上次使用的资料库。主动关闭资料库后，下次从这里开始。</small>
          </section>
        </div>
      </main>
      <WorkbenchTourDialog open={tourOpen} returnFocusRef={tourButtonRef} onClose={() => setTourOpen(false)} />
    </div>
  );
}
