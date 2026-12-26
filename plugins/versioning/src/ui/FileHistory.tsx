import type { Settings } from "@huhu/contracts";
import { EntryInput } from "@huhu/ui/controls";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  Button,
  ChoiceSegmented,
  Combobox,
  Dialog,
  EmptyState,
  useCrossfadePaneActive,
  useNarrowNavigation,
} from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { ReviewDiff } from "@huhu/ui/review";
import { prepareTextReview } from "@huhu/ui/diff-model";
import { FileText, History, Pencil, Plus, RotateCcw } from "lucide-react";
import { host, requestOpenPath, useCapability, type ModuleProps } from "@huhu/workbench";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { VersioningLoading } from "./VersioningLoading.js";
import { t } from "./i18n.js";
import { useAct } from "./useVersioningAction.js";
import { useHistoryPages, type HistoryEntry as Entry } from "./useHistoryPages.js";
interface NoteRef {
  path: string;
  title: string;
}
type VersionSelection = { writable: boolean; pathTarget: string | null; onTarget(path: string): void };

export function FileHistory({
  writable,
  onNavigate,
  pathTarget,
  onTarget,
}: VersionSelection & { onNavigate?: ModuleProps["onNavigate"] }) {
  const settings = useCapability<Settings>("settings.get");
  const zone = settings.isError || settings.isFetching ? null : settings.data?.dateTime?.zone;
  const entryName = (entry: Entry) => entry.title || formatVaultInstant(entry.at, zone);
  const { act, error, pending, clearError } = useAct();
  const active = useCrossfadePaneActive();
  const narrow = useNarrowNavigation();
  const [returnedFrom, setReturnedFrom] = useState<string | null>(null);
  const notes = useCapability<NoteRef[]>("notes.list", { filter: "all" });
  const parts = pathTarget?.split("/") ?? [];
  const sel = parts[1] === "revision" ? (parts[2] ?? null) : null;
  const path = parts.slice(sel ? 3 : 2).join("/");
  const [name, setName] = useState("");
  const [ok, setOk] = useState(false);
  const [confirmation, setConfirmation] = useState<{ file: string; entry: Entry; version: string } | null>(null);
  const keepVersion = useRef<HTMLButtonElement>(null);
  const restoreTrigger = useRef<HTMLButtonElement>(null);
  const diffHeading = useRef<HTMLDivElement>(null);
  const chosenRow = useRef<HTMLButtonElement>(null);
  const file = path ? (notes.data?.find((note) => note.path === path)?.path ?? null) : (notes.data?.[0]?.path ?? null);
  const timeline = useHistoryPages(file, sel, active);
  const entries = file ? timeline.data : [];
  const chosen = (sel ? entries.find((e) => e.id === sel) : entries[0]) ?? null;
  const content = useCapability<{ text: string }>(
    "history.read",
    { path: chosen?.path, entryId: chosen?.id },
    { enabled: chosen !== null },
  );
  const current = useCapability<{ text: string; version: string }>(
    "notes.read",
    { path: file },
    { enabled: file !== null },
  );
  const [comparePrevious, setComparePrevious] = useState(false);
  const chosenIndex = chosen ? entries.findIndex((e) => e.id === chosen.id) : -1;
  const previous = chosenIndex >= 0 ? (entries[chosenIndex + 1] ?? null) : null;
  const base = comparePrevious && previous ? "previous" : "current";
  const previousContent = useCapability<{ text: string }>(
    "history.read",
    { path: previous?.path, entryId: previous?.id },
    { enabled: !!previous && active },
  );
  const comparison = base === "current" ? current : previousContent;
  const failedRead = notes.isError
    ? notes
    : timeline.isError
      ? timeline
      : content.isError
        ? content
        : comparison.isError
          ? comparison
          : null;
  const baseText = comparison.data?.text ?? null;
  // 与当前比：历史版本 → 当前内容；与前一版比：前一版 → 所选版本（这一版改了什么）。头部的 +n −m 与下面的差异视图同一份数据
  const diffBefore = base === "current" ? (content.data?.text ?? null) : baseText;
  const diffAfter = base === "current" ? baseText : (content.data?.text ?? null);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const readyForReview =
    !!chosen && notes.isSuccess && timeline.isSuccess && content.isSuccess && comparison.isSuccess && !failedRead;
  const exactReview = useMemo(
    () =>
      readyForReview && diffBefore !== null && diffAfter !== null ? prepareTextReview(diffBefore, diffAfter) : null,
    [readyForReview, diffBefore, diffAfter],
  );
  const prepared = useMemo(
    () =>
      exactReview && ignoreWhitespace ? prepareTextReview(exactReview.before, exactReview.after, true) : exactReview,
    [exactReview, ignoreWhitespace],
  );
  const stats = prepared && !("error" in prepared.result) ? prepared.result : null;
  // A whitespace view is presentation only. It cannot make a real comparison
  // that failed the exact review budget eligible for a restoration.
  const exactStats = exactReview && !("error" in exactReview.result) ? exactReview.result : null;
  const diffPanel = useRef<HTMLDivElement>(null);
  const scroll = useRef<{ top: number; left: number; entry: string } | null>(null);
  function changeBase(id: string) {
    if (base === id) return;
    const body = diffPanel.current?.querySelector<HTMLElement>(".hu-review-body");
    if (body && chosen) scroll.current = { top: body.scrollTop, left: body.scrollLeft, entry: chosen.id };
    setComparePrevious(id === "previous");
  }
  useLayoutEffect(() => {
    const saved = scroll.current;
    if (!saved || !stats) return;
    const body = diffPanel.current?.querySelector<HTMLElement>(".hu-review-body");
    if (body && saved.entry === chosen?.id) {
      body.scrollTop = saved.top;
      body.scrollLeft = saved.left;
    }
    scroll.current = null;
  }, [chosen?.id, stats, base]);

  const selection = useRef({ file, pathTarget, name, active });
  useLayoutEffect(() => {
    selection.current = { file, pathTarget, name, active };
    return () => {
      selection.current.active = false;
    };
  });
  const canSave =
    writable && !!file && !!name.trim() && current.isSuccess && !!current.data.version && !pending && !notes.isError;
  async function save() {
    if (!canSave || !file || !current.data) return;
    const before = selection.current;
    const entry = await act<Entry | null>(
      "history.checkpoint",
      { path: file, title: name.trim(), expectedVersion: current.data.version },
      { success: "版本已保存" },
    );
    const now = selection.current;
    if (!entry || !entry.id || before.file !== now.file || before.pathTarget !== now.pathTarget) return;
    if (before.name === now.name) setName("");
    if (!now.active) return;
    setOk(false);
    setComparePrevious(false);
    setReturnedFrom(null);
    onTarget(["history", "revision", entry.id, file].join("/"));
  }

  const restoring = pending === "history.restore";
  const canRestore =
    writable &&
    !!chosen &&
    !notes.isError &&
    !timeline.isError &&
    !!exactStats &&
    current.isSuccess &&
    !current.isError &&
    !!current.data.version &&
    content.data?.text !== current.data.text;
  const changed =
    confirmation &&
    (confirmation.file !== file ||
      confirmation.entry.id !== chosen?.id ||
      confirmation.version !== current.data?.version);
  async function restore() {
    if (!confirmation || changed || !canRestore || pending) return;
    const result = await act<{ restored: boolean }>("history.restore", {
      path: confirmation.file,
      entryId: confirmation.entry.id,
      expectedCurrentVersion: confirmation.version,
    });
    if (result) {
      setOk(result.restored);
      setConfirmation(null);
    }
  }
  return (
    <div className="version-body" data-testid="file-history">
      <MasterDetailPane
        breakpoint={narrow ? 820 : 600}
        masterWidth="250px"
        open={sel !== null && pathTarget !== returnedFrom}
        backLabel="文件历史"
        onBack={() => setReturnedFrom(pathTarget)}
        resolveReturnFocus={() => chosenRow.current}
        master={
          <aside className="version-sidebar">
            <div className="version-sidebar-title">{t.nav.history}</div>
            <label className="version-file-picker">
              {t.pickFile}
              <Combobox
                label={t.pickFile}
                value={file ?? ""}
                onChange={(v) => {
                  onTarget("history/file/" + v);
                  clearError();
                  setComparePrevious(false);
                  setName("");
                  setReturnedFrom(null);
                  setOk(false);
                }}
                options={(notes.data ?? []).map((n) => ({ value: n.path }))}
                emptyText="没有匹配的笔记"
                testId="history-file"
              />
            </label>
            <form
              className="version-sidebar-actions"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <EntryInput
                maxLength={80}
                disabled={!writable}
                aria-label={t.checkpointName}
                placeholder={t.checkpointName}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Button
                type="submit"
                icon={Plus}
                controlSize="compact"
                loading={pending === "history.checkpoint"}
                disabled={!canSave}
              >
                {t.checkpoint}
              </Button>
            </form>
            {error && !confirmation && narrow ? (
              <p role="alert" className="version-error">
                {error}
              </p>
            ) : null}
            <div className="version-entry-list">
              {timeline.anchored && (
                <Button
                  variant="ghost"
                  controlSize="compact"
                  onClick={() => {
                    if (!file) return;
                    onTarget("history/file/" + file);
                    setComparePrevious(false);
                    setReturnedFrom(null);
                  }}
                >
                  返回最新版本
                </Button>
              )}
              {entries.map((e) => (
                <Button
                  key={e.id}
                  variant="ghost"
                  layout="history"
                  icon={History}
                  ref={chosen?.id === e.id ? chosenRow : undefined}
                  aria-current={chosen?.id === e.id}
                  data-testid="history-entry"
                  onClick={() => {
                    clearError();
                    if (file) onTarget(["history", "revision", e.id, file].join("/"));
                    setReturnedFrom(null);
                    setOk(false);
                  }}
                >
                  <strong title={entryName(e)}>{entryName(e)}</strong>
                  <small>
                    {e.title && `${formatVaultInstant(e.at, zone)} · `}
                    {(t.source as Record<string, string>)[e.source] ?? e.source}
                  </small>
                </Button>
              ))}
              {timeline.next && !timeline.isError && (
                <Button
                  variant="ghost"
                  controlSize="compact"
                  disabled={timeline.loadingMore}
                  onClick={() => void timeline.loadMore()}
                  data-testid="history-load-earlier"
                >
                  {timeline.loadingMore ? "正在读取更早版本…" : entries.length ? "加载更早版本" : "继续查找更早版本"}
                </Button>
              )}
              {notes.isError || (file && timeline.isError) ? (
                <div role="alert">
                  <EmptyState
                    icon={History}
                    title="无法读取版本历史"
                    action={
                      <Button
                        controlSize="compact"
                        onClick={() => void (notes.isError ? notes.refetch() : timeline.refetch())}
                      >
                        重试读取
                      </Button>
                    }
                  />
                </div>
              ) : notes.isPending || (file && timeline.isPending) ? (
                <VersioningLoading label="正在读取版本历史" />
              ) : null}
              {file && timeline.isSuccess && entries.length === 0 && !timeline.next ? (
                <EmptyState icon={History} title={t.noHistory} hint="输入名称后保存，之后可以比较和恢复正文。" />
              ) : null}
              {file && current.isError && !chosen ? (
                <p role="alert">
                  无法读取当前正文 <Button onClick={() => void current.refetch()}>重试读取</Button>
                </p>
              ) : null}
              {notes.isSuccess && !file ? (
                <EmptyState icon={History} title={path ? "当前文件已不可用" : "请先创建笔记"} />
              ) : null}
            </div>
            <p className="version-note">每条历史属于一个文件。恢复前保留当前有效正文；查看差异不会改写内容。</p>
          </aside>
        }
        detail={
          <main className="version-main">
            {error && !confirmation && !narrow ? (
              <p role="alert" className="version-error">
                {error}
              </p>
            ) : null}
            {ok ? (
              <div role="status" className="version-note">
                {t.restored}
              </div>
            ) : null}
            <div className="version-diff-heading">
              <div ref={diffHeading} data-detail-focus tabIndex={-1}>
                <FileText size={15} aria-hidden />
                <strong title={file ?? ""}>{file ?? "—"}</strong>
              </div>
              <div className="row" data-control-toolbar="">
                <ChoiceSegmented
                  label="对比基准"
                  value={base}
                  onChange={changeBase}
                  items={[
                    { id: "current", label: "与当前内容", disabled: !chosen },
                    { id: "previous", label: "与前一版", disabled: !previous },
                  ]}
                />
                {stats ? (
                  <span className="version-diff-stats" data-testid="history-stats">
                    <span className="added">+{stats.added}</span> <span className="removed">−{stats.removed}</span>
                  </span>
                ) : null}
                {onNavigate ? (
                  <Button
                    variant="ghost"
                    icon={Pencil}
                    controlSize="compact"
                    data-testid="history-edit-current"
                    disabled={!file}
                    onClick={() => {
                      if (!file) return;
                      requestOpenPath(file, true);
                      onNavigate("notes");
                    }}
                  >
                    编辑当前文件
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  icon={RotateCcw}
                  controlSize="compact"
                  ref={restoreTrigger}
                  disabled={!canRestore || pending !== null}
                  onClick={() => {
                    clearError();
                    if (file && chosen && current.data)
                      setConfirmation({ file, entry: chosen, version: current.data.version });
                  }}
                >
                  {t.restore}
                </Button>
              </div>
            </div>
            {chosen ? (
              <div ref={diffPanel} className="version-diff version-diff-surface" data-testid="history-content">
                <div className="version-diff-labels" data-testid="version-diff-labels">
                  {base === "previous" && previous ? (
                    <>
                      <span>前一版本 · {entryName(previous)}</span>
                      <span>所选历史版本 · {entryName(chosen)}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        所选历史版本 · {entryName(chosen)}
                        {!previous && "（没有更早的版本）"}
                      </span>
                      <span>当前有效内容</span>
                    </>
                  )}
                </div>
                {stats && diffBefore === diffAfter ? (
                  <p role="status" className="version-note">
                    正文相同，没有内容差异。
                  </p>
                ) : null}
                {failedRead ? (
                  <div role="alert">
                    <EmptyState
                      icon={History}
                      title="无法读取版本差异"
                      action={
                        <Button controlSize="compact" onClick={() => void failedRead.refetch()}>
                          重试读取
                        </Button>
                      }
                    />
                  </div>
                ) : prepared ? (
                  <div className="version-panel-fill">
                    <ReviewDiff
                      prepared={prepared}
                      onIgnoreWhitespaceChange={setIgnoreWhitespace}
                      path={file ?? "document.md"}
                      writeClipboard={host()?.copyText}
                    />
                  </div>
                ) : (
                  <VersioningLoading label="正在读取版本差异" />
                )}
              </div>
            ) : failedRead ? (
              <div role="alert" className="version-diff version-diff-surface">
                <EmptyState
                  icon={History}
                  title="无法读取版本差异"
                  action={
                    <Button controlSize="compact" onClick={() => void failedRead.refetch()}>
                      重试读取
                    </Button>
                  }
                />
              </div>
            ) : notes.isPending ? (
              <VersioningLoading label="正在读取笔记" />
            ) : file ? (
              sel && timeline.isSuccess ? (
                <EmptyState icon={History} title="所选历史版本已不可用" hint="请在文件历史中重新选择版本。" />
              ) : null
            ) : (
              <div className="version-panel-fill">
                <EmptyState icon={History} variant="page" title="暂无可查看历史的笔记" />
              </div>
            )}
          </main>
        }
      />
      <Dialog
        open={confirmation !== null}
        title={t.restore}
        description="恢复前会保留当前有效正文。"
        initialFocusRef={keepVersion}
        returnFocusRef={narrow ? restoreTrigger : chosenRow}
        resolveReturnFocus={() => diffHeading.current}
        onClose={() => setConfirmation(null)}
        busy={restoring}
        error={confirmation ? (changed && !restoring ? t.conflict : error) : null}
        actions={
          <>
            <Button ref={keepVersion} disabled={restoring} onClick={() => setConfirmation(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              disabled={!canRestore || !!changed}
              loading={restoring}
              onClick={() => void restore()}
            >
              确认恢复
            </Button>
          </>
        }
      >
        <p className="version-confirm-target">
          {confirmation?.file} · {confirmation && entryName(confirmation.entry)}
        </p>
      </Dialog>
    </div>
  );
}
