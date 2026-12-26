import { useWebSelection } from "@huhu/workbench/web-location";
import { Badge, Button, CrossfadeSwitch, PageLayout } from "@huhu/ui";
import { Cloud, GitBranch, History, PackageOpen } from "lucide-react";
import { createPackageTransferEntry, useCapability, useEngine, type ModuleProps } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { VersioningLoading } from "./VersioningLoading.js";
import { ConflictView } from "./conflicts/ConflictView.js";
import { t } from "./i18n.js";
import { SyncPage } from "./sync/SyncPage.js";
import { useSyncStatus } from "./sync/useSyncStatus.js";
import { FileHistory } from "./FileHistory.js";
import { GitPage } from "./GitPage.js";
import type { GitStatus, Tab, VersionLocation } from "./versioning-location.js";

const TAB_ICON = { history: History, git: GitBranch, sync: Cloud } as const;
const lastLocation = new WeakMap<
  ReturnType<typeof useEngine>,
  { generation: number; vault: string; location: VersionLocation }
>();

/** 版本历史（原型）：顶部三个功能（文件历史 / Git / 同步）+ 左侧资源栏 + 主区。 */
export function VersioningModule(props: ModuleProps) {
  const engine = useEngine();
  return <VersioningView key={JSON.stringify([engine.vaultId, engine.connectionGeneration])} {...props} />;
}

function versioningSectionTarget(section: string): Partial<VersionLocation> | null {
  const parts = section.split("/");
  if (section === "history") return { tab: "history", history: null };
  if (parts[0] === "history") {
    const revision = parts[1] === "revision";
    if ((!revision && parts[1] !== "file") || (revision && !parts[2]) || !parts.slice(revision ? 3 : 2).join("/"))
      return null;
    return { tab: "history", history: section };
  }
  if (section === "git") return { tab: "git", git: "git/worktree" };
  if (parts[0] === "git" && ["worktree", "staged", "commits"].includes(parts[1] ?? ""))
    return { tab: "git", git: section };
  if (section === "sync" || section === "conflicts") return { tab: section };
  return null;
}

function VersioningView({ onNavigate, section, onSection, active }: ModuleProps) {
  const engine = useEngine();
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  const [initial] = useState(() => {
    const previous = lastLocation.get(engine);
    const saved =
      previous?.generation === engine.connectionGeneration && previous.vault === engine.vaultId
        ? previous.location
        : null;
    const incoming = active === false ? null : versioningSectionTarget(section);
    const fallback: VersionLocation = { tab: "history", history: null, git: null };
    const location: VersionLocation = { ...(saved ?? fallback), ...incoming };
    return { location, pending: !saved && !incoming };
  });
  const [current, setLocation] = useState(initial.location);
  const [awaitingDefault, setAwaitingDefault] = useState(initial.pending);
  const [defaultFallback, setDefaultFallback] = useState(false);
  const defaultIntent = useRef(initial.pending);
  const defaultGit = useCapability<GitStatus>("git.status", {}, { enabled: awaitingDefault && active !== false });
  const { tab, history: historyTarget, git: gitTarget } = current;
  const select = useCallback(
    (update: Partial<VersionLocation>) => {
      // An explicit user or route choice cancels the default synchronously,
      // even while Git status is in flight.
      defaultIntent.current = false;
      setAwaitingDefault(false);
      const location = { ...current, ...update };
      lastLocation.set(engine, { generation: engine.connectionGeneration, vault: engine.vaultId, location });
      setLocation(location);
    },
    [current, engine],
  );
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set(awaitingDefault ? [] : [tab]));
  if (!awaitingDefault && !visited.has(tab)) setVisited(new Set([...visited, tab]));
  const selectTab = (next: Tab) => select({ tab: next });
  const location = tab === "history" ? historyTarget : tab === "git" ? (gitTarget ?? "git") : tab;
  useWebSelection("versioning", location, (id) => {
    // Absence of a locator is not an instruction to discard the saved
    // same-vault position or to beat the initial repository-status decision.
    if (!id) return;
    const page = id.split("/")[0];
    if (page === "git") {
      const commit = id.split("/")[2];
      const graph = current.graph;
      select({
        tab: "git",
        git: id,
        ...(graph && id.startsWith("git/commits")
          ? { graph: { ...graph, commit, expanded: commit ? true : undefined, file: undefined } }
          : {}),
      });
    } else if (page === "sync" || page === "conflicts") select({ tab: page });
    else select({ tab: "history", history: id === "history" ? null : id });
  });
  // Explicit domain navigation is a one-shot UI locator, not a permission.
  // FileHistory retains its existing path and entry checks.
  const consumedSection = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!section) {
      consumedSection.current = null;
      return;
    }
    if (active === false || consumedSection.current === section) return;
    const target = versioningSectionTarget(section);
    if (!target) return;
    consumedSection.current = section;
    select(target);
    onSection("");
  }, [active, onSection, section, select]);
  useLayoutEffect(() => {
    if (
      !defaultIntent.current ||
      active === false ||
      defaultGit.isError ||
      defaultGit.isFetching ||
      !defaultGit.isSuccess ||
      !defaultGit.data
    )
      return;
    // Do not mount any file-history body until the actual fresh-repo default
    // is settled. An initialized project starts at the real Git graph.
    if (defaultGit.data.installed !== false && defaultGit.data.isRepo) {
      select({ tab: "git", git: "git/commits", gitReturn: "git/worktree" });
    } else {
      setDefaultFallback(true);
      select({ tab: "history", history: null });
    }
  }, [active, defaultGit.data, defaultGit.isError, defaultGit.isFetching, defaultGit.isSuccess, select]);
  const visit = useRef<object | null>(null);
  useLayoutEffect(() => {
    if (active === false) return;
    visit.current = {};
    return () => {
      visit.current = null;
    };
  }, [active, engine]);
  const openTransfers = () => {
    const source = visit.current;
    if (!source || !onNavigate) return;
    onNavigate(
      "settings",
      "data",
      createPackageTransferEntry(engine, () => visit.current === source),
    );
  };
  const syncStatus = useSyncStatus();
  const state = syncStatus.current?.name;
  const writable = vault.isSuccess && vault.data?.readOnly === false && !vault.isError && syncStatus.writable;
  return (
    <div className="hu-module-layout version-module" data-testid="versioning-module">
      <PageLayout
        title={t.heading}
        actions={
          <nav aria-label="版本功能" className="version-nav">
            {(["history", "git", "sync"] as const).map((k) => {
              const Icon = TAB_ICON[k];
              return (
                <Button
                  key={k}
                  variant="ghost"
                  controlSize="compact"
                  icon={Icon}
                  aria-pressed={tab === k || (k === "sync" && tab === "conflicts")}
                  data-testid={`versioning-nav-${k}`}
                  onClick={() => selectTab(k)}
                >
                  {t.nav[k]}
                  {k === "sync" && state && state !== "idle" && state !== "not-configured" ? (
                    <Badge tone={state === "conflict" || state === "auth-failed" ? "danger" : "warning"}>
                      {t.sync.state[state] ?? state}
                    </Badge>
                  ) : null}
                </Button>
              );
            })}
            {onNavigate && (
              <Button icon={PackageOpen} controlSize="compact" onClick={openTransfers}>
                数据包导入与导出
              </Button>
            )}
          </nav>
        }
      >
        <div className="version-contents">
          {tab !== "sync" && syncStatus.notice}
          {vault.isError ? (
            <p role="alert" className="version-error">
              无法确认资料库写入权限
              <Button onClick={() => void vault.refetch()}>重试读取</Button>
            </p>
          ) : vault.data?.readOnly || state === "read-only" ? (
            <p role="status" className="version-note">
              资料库以只读方式打开，可查看历史和差异，无法保存、恢复或同步。
            </p>
          ) : null}
          {tab === "history" &&
          defaultFallback &&
          defaultGit.isSuccess &&
          !defaultGit.isFetching &&
          !defaultGit.isError &&
          defaultGit.data &&
          !defaultGit.data.isRepo ? (
            <div className="version-note">
              {defaultGit.data.installed === false ? "尚未安装 Git，可查看文件历史。" : "此资料库尚未初始化 Git。"}
              <Button variant="ghost" onClick={() => select({ tab: "git", git: "git/worktree" })}>
                前往 Git
              </Button>
            </div>
          ) : null}
          {awaitingDefault ? (
            defaultGit.isError ? (
              <div role="alert" className="version-error">
                无法读取 Git 状态。
                <Button onClick={() => void defaultGit.refetch()}>重试读取</Button>
                <Button variant="ghost" onClick={() => select({ tab: "history", history: null })}>
                  查看文件历史
                </Button>
              </div>
            ) : (
              <VersioningLoading label="正在读取 Git 状态" />
            )
          ) : (
            <CrossfadeSwitch
              className="version-surface"
              activeKey={tab}
              panes={[...visited].map((key) => ({
                key,
                node:
                  key === "history" ? (
                    <FileHistory
                      writable={writable}
                      pathTarget={historyTarget}
                      onTarget={(history) => select({ history })}
                      onNavigate={onNavigate}
                    />
                  ) : key === "git" ? (
                    <GitPage writable={writable} viewActive={active !== false} location={current} select={select} />
                  ) : (
                    <div className="version-body">
                      <main className="version-main">
                        <div className="version-sync-main">
                          {key === "sync" ? (
                            <SyncPage
                              writable={writable}
                              onResolve={() => selectTab("conflicts")}
                              onOpenSettings={() => onNavigate?.("settings", "versioning")}
                            />
                          ) : (
                            <ConflictView onBack={() => selectTab("sync")} />
                          )}
                        </div>
                      </main>
                    </div>
                  ),
              }))}
            />
          )}
        </div>
      </PageLayout>
    </div>
  );
}
