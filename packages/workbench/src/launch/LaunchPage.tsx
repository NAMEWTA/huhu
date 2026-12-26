import { THEME_IDS, type ThemeId } from "@huhu/contracts";
import { ContentButton } from "@huhu/ui/controls";
import { ActionMenu, Button, Dialog, IconButton } from "@huhu/ui";
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Compass,
  Folder,
  FolderOpen,
  FolderPlus,
  ListTodo,
  NotebookPen,
  Palette,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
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
  const [demoOpen, setDemoOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [preview, setPreview] = useState<{ theme: ThemeId; mode: "light" | "dark" }>();
  const demoRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const themeRef = useRef<HTMLButtonElement>(null);
  const [managed, setManaged] = useState(state.demo);
  useEffect(() => setManaged(state.demo), [state.demo]);
  const demo = managed;
  const tourButtonRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState<{ message: string; code: string; target: string } | null>(
    state.error ? { message: state.error, code: "INTERNAL", target: "" } : null,
  );
  useEffect(() =>
    h?.appMenu?.onAction((action) => {
      if (tourOpen || demoOpen || action.kind !== "vault") return;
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
  const pickDemo = guarded(async () => run("打开示例", await h.pickOpenPath("directory"), (t) => vault.openDemo(t)));
  const openManaged = (create: boolean) =>
    guarded(async () => {
      if (!demo) return;
      setDemoOpen(false);
      await run("打开示例", create ? demo.next : demo.last, async (path) => {
        try {
          const result = await vault.managedDemo(path, create);
          if (!result.ok) setManaged((await vault.state()).demo);
          return result;
        } catch (error) {
          setManaged((await vault.state()).demo);
          throw error;
        }
      });
    })();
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
    <div
      className="shell-vault-launch"
      data-theme={preview?.theme}
      data-mode={preview?.mode}
      data-testid="vault-launch"
    >
      <WindowTitleBar
        actions={
          <>
            <Button
              ref={themeRef}
              variant="ghost"
              icon={Palette}
              disabled={busy}
              aria-expanded={themeOpen}
              aria-haspopup="menu"
              data-testid="vault-preview"
              onClick={() => setThemeOpen(!themeOpen)}
            >
              主题预览
            </Button>
            <ActionMenu
              label="预览启动页主题"
              open={themeOpen}
              anchor={themeRef.current}
              onOpenChange={setThemeOpen}
              align="end"
              items={THEME_IDS.flatMap((theme) =>
                (["light", "dark"] as const).map((mode) => ({
                  id: theme + "-" + mode,
                  label: theme[0]!.toUpperCase() + theme.slice(1) + " · " + (mode === "light" ? "浅色" : "深色"),
                  run: () => setPreview({ theme, mode }),
                })),
              )}
            />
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
            <p>笔记、任务和工作空间都保存在你选择的文件夹里。</p>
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
            <div className="shell-demo-actions">
              <Button
                ref={demoRef}
                icon={BookOpen}
                data-testid="vault-demo"
                disabled={busy || !demo}
                onClick={() => (demo?.last ? setDemoOpen(true) : void openManaged(true))}
              >
                一键体验示例资料库
              </Button>
              <IconButton
                ref={moreRef}
                icon={ChevronDown}
                label="更多示例选项"
                data-testid="vault-demo-more"
                disabled={busy}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => setMoreOpen(!moreOpen)}
              />
              <ActionMenu
                label="更多示例选项"
                open={moreOpen}
                anchor={moreRef.current}
                onOpenChange={setMoreOpen}
                align="end"
                items={[
                  {
                    id: "pick",
                    testId: "vault-demo-folder",
                    label: "选定文件夹创建示例库",
                    icon: Folder,
                    run: () => void pickDemo(),
                  },
                ]}
              />
            </div>
            <small data-testid="vault-demo-path">
              {demo ? "受管示例保存在 " + (demo.last ?? demo.next) : "受管目录不可用，可在更多示例选项中选择文件夹。"}
            </small>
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
            <h2>{state.recent.length ? "最近打开" : "从这里开始"}</h2>
            {state.recent.length === 0 && (
              <ul className="shell-launch-highlights">
                <li>
                  <NotebookPen aria-hidden />
                  <div>
                    <strong>整理笔记</strong>
                    <p>用双向链接串联 Markdown 文档。</p>
                  </div>
                </li>
                <li>
                  <ListTodo aria-hidden />
                  <div>
                    <strong>安排今天</strong>
                    <p>把待办、计划和提醒放在一起。</p>
                  </div>
                </li>
                <li>
                  <ShieldCheck aria-hidden />
                  <div>
                    <strong>保管资料</strong>
                    <p>文件留在本机，按需导出备份。</p>
                  </div>
                </li>
              </ul>
            )}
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
      <Dialog
        open={demoOpen}
        title="打开示例资料库"
        returnFocusRef={demoRef}
        onClose={() => setDemoOpen(false)}
        actions={
          <>
            <Button disabled={busy} data-testid="vault-demo-new" onClick={() => void openManaged(true)}>
              新建全新示例副本
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              data-testid="vault-demo-resume"
              onClick={() => void openManaged(false)}
            >
              继续打开上次示例副本
            </Button>
          </>
        }
      >
        <p>继续编辑会保留之前的修改。新建副本不会覆盖原文件。</p>
        <p className="shell-demo-location">上次副本　{demo?.last}</p>
        <p className="shell-demo-location">新副本　{demo?.next}</p>
      </Dialog>
      <WorkbenchTourDialog open={tourOpen} returnFocusRef={tourButtonRef} onClose={() => setTourOpen(false)} />
    </div>
  );
}
