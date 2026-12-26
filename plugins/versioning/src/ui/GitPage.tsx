import { EntryInput } from "@huhu/ui/controls";
import { Button, CollapsibleRow, EmptyState, FileIcon, Segmented } from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { FileTree } from "@huhu/ui/file-tree";
import { ReviewPatch } from "@huhu/ui/review";
import { FileText, GitBranch, Search } from "lucide-react";
import { GitCommitReviewForm } from "./GitCommitReviewForm.js";
import { VaultCommitGraph } from "./VaultCommitGraph.js";
import { VersioningLoading } from "./VersioningLoading.js";
import { t } from "./i18n.js";
import { useGitPage, type GitPageProps } from "./useGitPage.js";
import { GitMutationReceipt, GitCommitDialog } from "./GitMutationFeedback.js";

export function GitPage(props: GitPageProps) {
  const { writable, location, select } = props;
  const state = useGitPage(props);
  const {
    act,
    error,
    pending,
    graphOpen,
    pathTarget,
    graphTrigger,
    returnArea,
    areaTabs,
    narrow,
    status,
    vault,
    confirmation,
    commitTrigger,
    msg,
    updateMessage,
    returnedFrom,
    setReturnedFrom,
    area,
    fileQuery,
    setFileQuery,
    fileLayout,
    setFileLayout,
    setTransition,
    selectedRow,
    listSearch,
    selected,
    files,
    staged,
    changes,
    areaFiles,
    shown,
    target,
    diffLabel,
    verifiedStaged,
    diff,
    stagedPreviewMatches,
    mutation,
    currentApproval,
    unmerged,
    blocked,
    reviewEnabled,
    waitingCommitApproval,
    openCommitReview,
    reviewIntent,
    discard,
    selectTarget,
    unstageAvailable,
    countId,
    refreshPreview,
    refreshGit,
    moveIndex,
    rowAction,
    rows,
  } = state;
  function openSync() {
    reviewIntent.cancel();
    select({ tab: "sync" });
  }
  const receiptNotice = <GitMutationReceipt active={state.active} mutation={mutation} />;
  if (status.isError)
    return (
      <div className="version-body version-git-body">
        {receiptNotice}
        <div role="alert">
          <EmptyState
            icon={GitBranch}
            title="无法读取 Git 状态"
            action={
              <Button controlSize="compact" onClick={() => void status.refetch()}>
                重试读取
              </Button>
            }
          />
        </div>
      </div>
    );
  if (!status.data || (graphOpen && vault.isPending))
    return (
      <div className="version-body version-git-body">
        {receiptNotice}
        <VersioningLoading label="正在读取 Git 状态" />
      </div>
    );
  if (status.data.installed === false) {
    return (
      <div className="version-body version-git-body" data-testid="git-missing">
        {receiptNotice}
        <main className="version-main">
          <EmptyState
            icon={GitBranch}
            title="需要安装 Git"
            hint="Git 页与同步需要本机安装 Git。Windows：安装 Git for Windows（git-scm.com）；macOS：在终端运行 xcode-select --install 或用 Homebrew 安装 git；Linux：用发行版的包管理器安装 git。装好后重新打开此页。"
          />
        </main>
      </div>
    );
  }
  if (!status.data.isRepo) {
    return (
      <div className="version-body version-git-body" data-testid="git-not-repo">
        {receiptNotice}
        <main className="version-main">
          <EmptyState
            icon={GitBranch}
            title={t.git.notRepo}
            hint={t.git.initNote}
            action={
              <Button
                variant="primary"
                disabled={blocked}
                loading={pending === "git.init"}
                onClick={() => {
                  if (!mutation.isBlocked())
                    void act("git.init", {}, { success: "已初始化 Git 仓库", refresh: refreshGit });
                }}
              >
                {t.git.init}
              </Button>
            }
          />
          {error ? (
            <p role="alert" className="version-error">
              {error}
            </p>
          ) : null}
        </main>
      </div>
    );
  }
  return (
    <div className="version-body version-git-body" data-testid="git-page">
      {receiptNotice}
      {graphOpen ? (
        <VaultCommitGraph
          root={vault.data?.root ?? "当前资料库"}
          source="资料库 Git"
          onOpenSync={openSync}
          returnLabel="返回 Git 变更"
          worktree={{
            unstaged: status.isSuccess && !status.isFetching ? changes.length : null,
            staged: status.isSuccess && !status.isFetching ? staged.length : null,
            onOpen: () => {
              const nextArea =
                status.isSuccess && !status.isFetching && !changes.length && staged.length ? "staged" : "worktree";
              returnArea.current = nextArea;
              select({ git: "git/" + nextArea, gitReturn: "git/" + nextArea });
            },
          }}
          selection={location.graph}
          linkedCommit={location.git?.split("/")[2]}
          onSelectionChange={(graph) =>
            select({ graph, git: graph.commit ? "git/commits/" + graph.commit : "git/commits" })
          }
          onClose={() => select({ git: pathTarget })}
        />
      ) : null}
      <div className="version-git-changes" hidden={graphOpen}>
        {unmerged ? (
          <p role="status" className="version-note">
            暂存区存在未解决的 Git 冲突；仍可浏览变更，请先完成冲突解决再暂存或提交。
          </p>
        ) : null}
        {error && !confirmation ? (
          <p role="alert" className="version-error">
            {error}
          </p>
        ) : null}
        <MasterDetailPane
          breakpoint={narrow ? 820 : 600}
          masterWidth="250px"
          open={Boolean(selected && pathTarget !== returnedFrom && target)}
          onBack={() => {
            reviewIntent.cancel();
            setReturnedFrom(pathTarget);
          }}
          backLabel="变更列表"
          resolveReturnFocus={(trigger) => selectedRow.current ?? trigger ?? listSearch.current}
          master={
            <aside className="version-sidebar">
              <div className="version-sidebar-title">
                <GitBranch size={14} aria-hidden />
                <span>{status.data.branch ?? "分离 HEAD"}</span>
                <Button
                  variant="ghost"
                  controlSize="compact"
                  disabled={pending !== null || mutation.blocked}
                  loading={status.isFetching}
                  onClick={() => void refreshPreview()}
                >
                  刷新变更
                </Button>
              </div>
              <div className="version-git-filters">
                {(
                  [
                    ["worktree", "工作区"],
                    ["staged", "暂存区"],
                  ] as const
                ).map(([k, label]) => (
                  <Button
                    key={k}
                    ref={(element) => {
                      areaTabs.current[k] = element;
                    }}
                    variant="ghost"
                    controlSize="compact"
                    aria-label={label}
                    aria-describedby={`${countId}-${k}`}
                    aria-pressed={area === k}
                    onClick={() => selectTarget("git/" + k)}
                  >
                    {label}
                    <span id={`${countId}-${k}`} className="version-tab-count">
                      {k === "worktree" ? changes.length : staged.length}
                    </span>
                  </Button>
                ))}
                <Button
                  ref={graphTrigger}
                  disabled={vault.isPending}
                  variant="ghost"
                  controlSize="compact"
                  onClick={() => {
                    reviewIntent.cancel();
                    select({
                      gitReturn: pathTarget ?? "git/worktree",
                      git: location.graph?.commit ? "git/commits/" + location.graph.commit : "git/commits",
                    });
                  }}
                >
                  {t.git.log}
                </Button>
                <Button variant="ghost" controlSize="compact" data-testid="changes-open-sync" onClick={openSync}>
                  推送与同步
                </Button>
              </div>
              <div className="version-search">
                <Search size={13} aria-hidden />
                <EntryInput
                  ref={listSearch}
                  type="search"
                  aria-label="搜索变更文件"
                  placeholder="搜索文件…"
                  value={fileQuery}
                  onChange={(e) => {
                    reviewIntent.cancel();
                    setFileQuery(e.target.value);
                  }}
                />
              </div>
              <div className="version-index-actions">
                <Button
                  controlSize="compact"
                  disabled={areaFiles.length === 0 || blocked || !unstageAvailable}
                  loading={
                    pending === "all-index" ||
                    (mutation.value.phase === "sending" && mutation.value.key === "all-index")
                  }
                  onClick={() => void moveIndex(areaFiles, "all-index")}
                >
                  {area === "staged" ? t.git.unstageAll : t.git.stageAll}
                </Button>
                <Segmented<"list" | "tree">
                  label="文件显示方式"
                  value={fileLayout}
                  onChange={(layout) => {
                    reviewIntent.cancel();
                    setFileLayout(layout);
                  }}
                  options={[
                    { value: "list", label: "列表" },
                    { value: "tree", label: "目录树" },
                  ]}
                />
              </div>
              <div className="version-entry-list">
                {fileLayout === "tree" && shown.length ? (
                  <>
                    <FileTree
                      key={area}
                      entries={shown.map((file) => {
                        const code = area === "staged" || file.index === "?" ? file.index : file.worktree;
                        return {
                          path: file.path,
                          kind: "file",
                          title: file.from ? `${file.from} → ${file.path}` : file.path,
                          detail: code,
                          description: fileStatusLabels[code] ?? code,
                        };
                      })}
                      label={area === "staged" ? "暂存区文件" : "工作区文件"}
                      selected={target?.path}
                      initiallyOpen
                      onSelect={(file) => selectTarget(["git", area, file].join("/"))}
                      itemTestId={area === "staged" ? "git-staged" : "git-change"}
                    />
                    {target && !narrow ? rowAction(target) : null}
                  </>
                ) : (
                  <>
                    <ul
                      className="hu-file-path-list version-path-list"
                      aria-label={area === "staged" ? "暂存区文件" : "工作区文件"}
                    >
                      {rows.map(({ file, exiting }) => {
                        const code = area === "staged" || file.index === "?" ? file.index : file.worktree;
                        const title = file.from ? `${file.from} → ${file.path}` : file.path;
                        return (
                          <CollapsibleRow
                            as="li"
                            key={file.path}
                            collapsing={exiting}
                            data-testid={exiting ? undefined : area === "staged" ? "git-staged" : "git-change"}
                            onCollapsed={() =>
                              setTransition(
                                (current) =>
                                  current && {
                                    ...current,
                                    rows: current.rows.filter((row) => row.file.path !== file.path),
                                  },
                              )
                            }
                          >
                            <Button
                              variant="ghost"
                              layout="item"
                              controlSize="compact"
                              ref={target?.path === file.path ? selectedRow : undefined}
                              aria-pressed={target?.path === file.path}
                              title={title}
                              onClick={() => selectTarget(["git", area, file.path].join("/"))}
                            >
                              <FileIcon name={file.path} />
                              <span className="hu-file-path-name">{title}</span>
                              <span className="hu-file-path-status" aria-label={fileStatusLabels[code] ?? code}>
                                {code}
                              </span>
                            </Button>
                            {rowAction(file)}
                          </CollapsibleRow>
                        );
                      })}
                    </ul>
                    {rows.length ? null : (
                      <p className="muted small">{files.length === 0 ? t.git.clean : "此区域没有匹配的变更"}</p>
                    )}
                  </>
                )}
              </div>
              {area === "staged" ? (
                <GitCommitReviewForm
                  hasBaseline={!!status.data.workbenchRepository}
                  approval={currentApproval}
                  waitingApproval={waitingCommitApproval}
                  enabled={reviewEnabled}
                  blocked={blocked}
                  writable={writable}
                  mutationBlocked={mutation.blocked}
                  isBlocked={mutation.isBlocked}
                  message={msg}
                  intent={reviewIntent}
                  trigger={commitTrigger}
                  open={openCommitReview}
                  onMessage={updateMessage}
                />
              ) : null}
            </aside>
          }
          detail={
            <main className="version-main">
              <div className="version-diff-heading">
                <div data-detail-focus tabIndex={-1}>
                  <FileText size={15} aria-hidden />
                  <strong title={target?.path}>{target?.path ?? "—"}</strong>
                </div>
                {target && fileLayout === "tree" && narrow ? rowAction(target) : null}
                {discard.trigger}
              </div>
              {discard.notice}
              <div className="version-diff version-diff-surface">
                {area === "staged" && !verifiedStaged ? (
                  <p role="status" className="muted small">
                    此差异尚未绑定可核验的暂存基线；请刷新后核对。
                  </p>
                ) : null}
                {diff.isError ? (
                  <div role="alert">
                    <EmptyState
                      icon={GitBranch}
                      title="无法读取 Git 差异"
                      action={<Button onClick={() => void refreshPreview()}>重试读取</Button>}
                    />
                  </div>
                ) : diff.data && !stagedPreviewMatches ? (
                  <EmptyState
                    icon={GitBranch}
                    title="暂存基线已变化"
                    action={<Button onClick={() => void refreshPreview()}>刷新差异</Button>}
                  />
                ) : diff.data?.diff ? (
                  <div className="version-panel-fill">
                    <ReviewPatch patch={diff.data.diff} label={diffLabel} />
                  </div>
                ) : diff.isPending && target ? (
                  <VersioningLoading label="正在读取 Git 差异" />
                ) : (
                  <EmptyState icon={GitBranch} title="当前没有可比较的变更" />
                )}
              </div>
            </main>
          }
        />
      </div>
      {discard.dialog}
      <GitCommitDialog state={state} />
    </div>
  );
}

const fileStatusLabels: Record<string, string> = {
  A: "新增",
  M: "已修改",
  D: "已删除",
  R: "已重命名",
  "?": "未跟踪",
  "??": "未跟踪",
  C: "已复制",
  U: "冲突",
  T: "类型变更",
};
