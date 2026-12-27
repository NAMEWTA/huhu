import "./date-format-samples.css";
import { StorageFileBrowser } from "./StorageFileBrowser.js";
import { formatStorageSize, type ManagedFile } from "./storage-file-projection.js";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  useCrossfadePaneActive,
  SettingsGroup,
  SettingsRow,
  Badge,
  Button,
  ChoiceSegmented,
  ChoiceSwitch,
  CrossfadeSwitch,
  Dialog,
  Field,
  Segmented,
} from "@huhu/ui";
import { CheckCircle2, Database, Download, Folder, PackageOpen, RefreshCw, ShieldCheck, Upload } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { takePackageTransferEntry } from "./transfer-navigation.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { useWorkbenchTimeZone } from "./WorkbenchTimeZone.js";
import { t } from "../i18n/zh-CN.js";
import { BrowserPackages } from "./BrowserPackages.js";
import { useSettingsData } from "./settings-data.js";
import { PackageTransferProgress } from "./PackageTransferProgress.js";
import { useDesktopPackages } from "./useDesktopPackages.js";
import "./storage.css";

interface Info {
  name?: string;
  counts: Record<string, number>;
  canManageIndex: boolean;
  indexing: boolean;
  readOnly: boolean;
}
type StorageTab = "files" | "index" | "export" | "rules";

/** 设置 → 数据与存储：索引重建（可取消，取消后旧索引继续使用）、导出受管数据包、导入数据包到新目录。 */
export function StoragePage() {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const qc = useQueryClient();
  const mounted = useRef(true);
  const viewEngine = useRef(engine);
  viewEngine.current = engine;
  const info = useCapability<Info & { name: string }>("vault.info", {});
  const { s: settings, update } = useSettingsData();
  const pending = useCapability<
    { opId: string; kind: string; state: string; createdAt: string; attention: string[] }[]
  >("vault.pendingOperations", {});
  const files = useCapability<{ files: ManagedFile[]; truncated: boolean }>("vault.managedFiles", {});
  const c = t.settings.storage;
  const [tab, setTab] = useState<StorageTab>("files");
  const active = useCrossfadePaneActive();
  useLayoutEffect(() => {
    if (active && takePackageTransferEntry(engine)) setTab("export");
  }, [active, engine]);
  const [busy, setBusy] = useState<"reindex" | "export" | "import" | "clear" | null>(null);
  const reindexRun = useRef(0);
  const [cancelling, setCancelling] = useState(false);
  const cancelClear = useRef<HTMLButtonElement>(null);
  const promptRun = useRef<{ engine: typeof engine } | null>(null);
  const [promptSaving, setPromptSaving] = useState<typeof promptRun.current>(null);
  useEffect(() => {
    mounted.current = true;
    promptRun.current = null;
    setPromptSaving(null);
    setMsg((previous) =>
      previous?.testid === "storage-export-msg" || previous?.testid === "storage-import-msg" ? null : previous,
    );
    setBusy((previous) => (previous === "export" || previous === "import" ? null : previous));
    return () => {
      mounted.current = false;
      promptRun.current = null;
    };
  }, [engine]);
  const [confirmClear, setConfirmClear] = useState(false);
  const canManageIndex = !info.isError && info.data?.canManageIndex === true;
  const canClear = canManageIndex && !info.data?.readOnly;
  useLayoutEffect(() => {
    if (!canClear) setConfirmClear(false);
  }, [canClear]);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string; testid: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const fail = (e: unknown, testid: string) =>
    setMsg({ kind: "error", text: e instanceof Error ? e.message : String(e), testid });

  const {
    exported,
    imported,
    purpose,
    attachments,
    zipPath,
    targetDir,
    changePurpose,
    changeAttachments,
    changePath,
    doExport,
    doImport,
    checkPackage,
    cancelPackage,
    packageOperation,
    progressSupported,
    pkgProgress,
    h,
    exportLocked,
    importLocked,
    previousExport,
    previousImport,
  } = useDesktopPackages({ busy, setBusy, setMsg, fail });
  async function setPrompt(v: boolean) {
    if (promptRun.current?.engine === engine) return;
    const run = { engine };
    promptRun.current = run;
    setPromptSaving(run);
    const current = () => mounted.current && viewEngine.current === engine && promptRun.current === run;
    try {
      // Use the same serialized, protected SettingsModule owner as other
      // system pages. Its receipt updates the canonical settings query and
      // its existing error surface retains the last accepted value.
      await update({ storage: { promptBackupBeforeClose: v } });
    } catch (e) {
      if (current()) fail(e, "storage-export-msg");
    } finally {
      if (current()) {
        promptRun.current = null;
        setPromptSaving(null);
      }
    }
  }
  async function reindex() {
    reindexRun.current++;
    setBusy("reindex");
    setMsg(null);
    try {
      const r = await engine.call<{ completed: boolean }>("vault.reindex", {}, { write: true });
      setMsg({ kind: "ok", text: r.completed ? c.reindexDone : c.reindexCancelled, testid: "storage-reindex-msg" });
    } catch (e) {
      fail(e, "storage-reindex-msg");
    } finally {
      reindexRun.current++;
      setCancelling(false);
      setBusy(null);
      void refresh();
    }
  }
  async function clearIndex() {
    setBusy("clear");
    setMsg(null);
    try {
      const r = await engine.call<{ cleared: boolean }>("vault.clearIndex", {}, { write: true });
      setConfirmClear(false);
      setMsg({
        kind: "ok",
        text: r.cleared
          ? "已清除搜索索引：搜索暂时没有结果，点“从原始文件重建索引”即可恢复"
          : "正在重建索引，完成后再清除",
        testid: "storage-reindex-msg",
      });
    } catch (e) {
      fail(e, "storage-reindex-msg");
    } finally {
      setBusy(null);
    }
  }
  async function cancelReindex() {
    if (cancelling) return;
    const run = reindexRun.current;
    setCancelling(true);
    try {
      const r = await engine.call<{ cancelled: boolean }>("vault.reindexCancel", {}, { write: true });
      if (run !== reindexRun.current) return;
      if (!r.cancelled) setMsg({ kind: "ok", text: c.cannotCancel, testid: "storage-reindex-msg" });
      else if (busy !== "reindex") void refresh();
    } catch (e) {
      if (run === reindexRun.current) fail(e, "storage-reindex-msg");
    } finally {
      if (run === reindexRun.current) setCancelling(false);
    }
  }
  if (info.isError)
    return (
      <div role="alert" className="shell-storage-status-danger">
        {info.error instanceof Error ? info.error.message : String(info.error)}
      </div>
    );
  if (!info.data) return <p>{t.loading}</p>;
  const indexing = info.data.indexing || busy === "reindex";
  // managedFiles is a bounded projection, not total Vault occupancy or the search index.
  const listed = files.isError ? undefined : files.data;
  return (
    <div data-testid="settings-storage" className="shell-storage-view">
      <section className="shell-storage-ownership hu-card">
        <div className="shell-storage-symbol">
          <Folder size={29} strokeWidth={1.5} aria-hidden />
        </div>
        <div className="hu-flex-fill">
          <div className="row">
            <h2>{info.data.name}</h2>
            <Badge tone="success">Markdown + JSON</Badge>
          </div>
          <p>笔记、任务、设置和模块凭据保存在资料库内。搜索索引可从原文件重建。</p>
        </div>
        <div className="shell-storage-metrics">
          <div>
            <strong data-testid="storage-metric-files">{listed?.files.length ?? "—"}</strong>
            <span>已列出的受管文件</span>
          </div>
          <div>
            <strong>{listed ? formatStorageSize(listed.files.reduce((n, f) => n + f.size, 0)) : "—"}</strong>
            <span>已列出文件大小</span>
          </div>
        </div>
      </section>
      {listed?.truncated && (
        <p role="status" className="hu-hint-text">
          文件列表已达显示上限；上方数量和大小仅统计已返回的受管文件。
        </p>
      )}
      <div className="hu-storage-local-tabs">
        <Segmented<StorageTab>
          label="数据与存储分区"
          value={tab}
          onChange={setTab}
          testId="storage-tabs"
          options={[
            { value: "files", label: "文件结构", icon: Folder },
            { value: "index", label: "索引与恢复", icon: Database },
            { value: "export", label: "导出与迁移", icon: PackageOpen },
            { value: "rules", label: "存储规则", icon: ShieldCheck },
          ]}
        />
      </div>

      {msg ? (
        <div
          role={msg.kind === "error" ? "alert" : "status"}
          className={msg.kind === "error" ? "hu-callout danger" : "hu-callout"}
          data-testid={msg.testid}
        >
          <p>{msg.text}</p>
        </div>
      ) : null}

      <CrossfadeSwitch
        className="shell-storage-switch"
        paneClassName="shell-storage-pane"
        activeKey={tab}
        panes={[
          {
            key: tab,
            node: (
              <>
                {tab === "files" ? (
                  <StorageFileBrowser
                    files={files.isError ? [] : (files.data?.files ?? [])}
                    loading={files.isPending}
                    retry={() => void files.refetch()}
                    error={
                      files.isError ? (files.error instanceof Error ? files.error.message : String(files.error)) : null
                    }
                  />
                ) : null}
                {tab === "index" ? (
                  <div className="shell-storage-two-cards">
                    <SettingsGroup title={c.indexTitle}>
                      <p data-testid="storage-counts">
                        {c.counts(info.data.counts["files"] ?? 0, info.data.counts["notes"] ?? 0)}
                        {indexing ? `（${c.indexing}）` : ""}
                      </p>
                      <p className="hu-hint-text">{c.indexNote}</p>
                      {!canManageIndex && (
                        <p className="hu-hint-text">当前只能查看授权范围内的统计。整库索引请在桌面端管理。</p>
                      )}
                      <div className="row">
                        <Button
                          icon={RefreshCw}
                          onClick={() => void reindex()}
                          disabled={!canManageIndex || busy !== null || info.data.indexing}
                          loading={busy === "reindex"}
                          data-testid="storage-reindex"
                        >
                          {c.reindex}
                        </Button>
                        {indexing ? (
                          <Button
                            disabled={!canManageIndex}
                            loading={cancelling}
                            onClick={() => void cancelReindex()}
                            data-testid="storage-reindex-cancel"
                          >
                            {c.cancel}
                          </Button>
                        ) : null}
                        <Button
                          disabled={!canClear || busy !== null || indexing}
                          onClick={() => {
                            setMsg(null);
                            setConfirmClear(true);
                          }}
                          data-testid="storage-index-clear"
                        >
                          清除搜索索引
                        </Button>
                      </div>
                    </SettingsGroup>

                    <Dialog
                      open={confirmClear && canClear}
                      title="清除搜索索引？"
                      initialFocusRef={cancelClear}
                      busy={busy === "clear"}
                      error={msg?.kind === "error" ? msg.text : null}
                      onClose={() => setConfirmClear(false)}
                      actions={
                        <>
                          <Button ref={cancelClear} disabled={busy === "clear"} onClick={() => setConfirmClear(false)}>
                            取消
                          </Button>
                          <Button variant="danger" loading={busy === "clear"} onClick={() => void clearIndex()}>
                            确认清除
                          </Button>
                        </>
                      }
                    >
                      <p>搜索将暂时没有结果，可从原始文件重建索引。</p>
                    </Dialog>

                    <SettingsGroup title="未完成的操作" data-testid="storage-pending-ops">
                      {pending.isError ? (
                        <div role="alert">
                          无法读取未完成的操作。 <Button onClick={() => void pending.refetch()}>重试读取</Button>
                        </div>
                      ) : pending.isPending ? (
                        <p role="status">正在读取未完成的操作…</p>
                      ) : (pending.data ?? []).length === 0 ? (
                        <p className="hu-hint-text">没有未完成的操作。</p>
                      ) : (
                        <ul>
                          {(pending.data ?? []).map((o) => (
                            <li key={o.opId} data-testid="storage-pending-op">
                              <code>{o.kind}</code> · {o.state === "needs_attention" ? "需要人工处理" : "写入中断"} ·{" "}
                              {formatVaultInstant(o.createdAt, zone)}
                              {o.attention.length > 0 ? (
                                <small className="hu-hint-text">（{o.attention.join("、")}）</small>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="hu-hint-text">
                        多文件操作（如重命名带链接的笔记）写到一半被中断时会记在这里；启动时会尝试回滚，无法回滚的需要你确认文件内容。
                      </p>
                    </SettingsGroup>
                    <SettingsGroup title="保存与恢复的边界" className="shell-storage-recovery-boundary">
                      <ol className="shell-storage-steps">
                        <li>
                          <strong>先检测外部修改</strong>
                          <p>保存时携带当前版本，磁盘内容已被改动则拒绝覆盖。</p>
                        </li>
                        <li>
                          <strong>保留写入前的文件</strong>
                          <p>
                            写入前的备份与回执位于 <code>.huhu/operations/</code>，不是缓存，不会被清理。
                          </p>
                        </li>
                        <li>
                          <strong>失败时保留现场</strong>
                          <p>写入失败时保留内存中的修改，可以导出后再按备份恢复。</p>
                        </li>
                      </ol>
                    </SettingsGroup>
                  </div>
                ) : null}
                {tab === "export" &&
                  (engine.endpoint.host.kind === "browser" ? (
                    <>
                      <p className="hu-hint-text">{c.packageBoundary}</p>
                      <p className="hu-hint-text">网页导出的数据包不含模块凭据。</p>
                      <BrowserPackages key={engine.connectionGeneration} readOnly={info.data.readOnly} />
                    </>
                  ) : (
                    <div className="hu-settings-stack">
                      <SettingsGroup title={c.exportTitle}>
                        <p>{c.exportNote}</p>
                        <p className="hu-hint-text">{c.packageBoundary}</p>
                        <div className="shell-storage-export-grid">
                          <div>
                            <CheckCircle2 size={19} aria-hidden />
                            <strong>包含</strong>
                            <p>笔记、任务、档案、批注、设置与插件配置、内置指南，以及可选的附件。</p>
                          </div>
                          <div>
                            <Folder size={19} aria-hidden />
                            <strong>请自行保留</strong>
                            <p>
                              本机备份保留知识治理、墓碑与受管版本。普通文件的本机影子历史与运行状态保留在原 Vault。
                            </p>
                            <p>
                              数据包保留 Space 配置。Agent 分栏布局保存在当前设备的 Vault
                              运行目录，恢复后可重新选择外部工作目录。
                            </p>
                          </div>
                          <div>
                            <ShieldCheck size={19} aria-hidden />
                            <strong>保险箱仍是密文</strong>
                            <p>保险箱内容只导出密文，解锁仍需原主密码。</p>
                          </div>
                        </div>
                        <ChoiceSegmented
                          label="导出用途"
                          value={purpose}
                          onChange={(id) => {
                            if (id === "backup" || id === "share") changePurpose(id);
                          }}
                          items={[
                            { id: "backup", label: "本机备份", disabled: exportLocked },
                            { id: "share", label: "对外分享", disabled: exportLocked },
                          ]}
                        />
                        {purpose === "share" ? (
                          <p>
                            仅导出允许分享的当前知识内容，去掉知识治理、受管版本和受遗忘限制的原文。不附带模块凭据。
                          </p>
                        ) : (
                          <p>
                            本机备份会带走模块凭据，包括 MCP 来源凭据和 Git
                            远端认证。持有完整副本的人也能使用其中仍有效的凭据。
                          </p>
                        )}
                        <SettingsRow title={c.attachments}>
                          <ChoiceSwitch
                            checked={attachments}
                            disabled={exportLocked}
                            onChange={changeAttachments}
                            label={c.attachments}
                          />
                        </SettingsRow>
                        <SettingsRow
                          title="关闭前提示导出数据包"
                          description={
                            <>
                              <p className="hu-hint-text">关闭或切换资料库前先确认备份。</p>
                              {promptSaving?.engine === engine && <p role="status">正在保存备份提示设置…</p>}
                            </>
                          }
                        >
                          <ChoiceSwitch
                            checked={settings.storage.promptBackupBeforeClose}
                            disabled={promptSaving?.engine === engine}
                            onChange={(v) => void setPrompt(v)}
                            label="关闭前提示导出数据包"
                          />
                        </SettingsRow>
                        <Button
                          variant="primary"
                          icon={Download}
                          onClick={() => void doExport()}
                          disabled={busy !== null || previousExport || !h?.pickSavePath}
                          loading={busy === "export"}
                          data-testid="storage-export"
                        >
                          导出数据包
                        </Button>
                        {previousExport && !busy && (
                          <Button onClick={() => void checkPackage("export")}>核对原导出</Button>
                        )}
                        {!h?.pickSavePath && <p className="hu-hint-text">当前宿主不支持选择导出位置。</p>}
                        {packageOperation?.engine === engine && packageOperation.kind === "export" && (
                          <>
                            {progressSupported && <PackageTransferProgress value={pkgProgress} kind="export" />}
                            <Button variant="ghost" onClick={cancelPackage}>
                              取消等待导出
                            </Button>
                          </>
                        )}
                        {exported ? (
                          <div role="status" className="shell-date-format-samples" data-testid="storage-export-result">
                            <div>
                              <span>{c.resultPath}</span>
                              <code data-testid="export-path">{exported.path}</code>
                            </div>
                            <div>
                              <span>{c.resultSize}</span>
                              <code data-testid="export-size">
                                {formatStorageSize(exported.size)}（{c.files(exported.files)}）
                              </code>
                            </div>
                            <div>
                              <span>SHA-256</span>
                              <code data-testid="export-sha">{exported.sha256}</code>
                            </div>
                          </div>
                        ) : null}
                      </SettingsGroup>

                      <SettingsGroup title={c.importTitle}>
                        <p>{c.importNote}</p>
                        <Field label={c.zipPath}>
                          <div className="row">
                            <input
                              aria-label={c.zipPath}
                              data-testid="storage-import-zip"
                              value={zipPath}
                              disabled={importLocked}
                              onChange={(e) => changePath("zip", e.target.value)}
                            />
                            {h?.pickOpenPath ? (
                              <Button
                                disabled={importLocked}
                                onClick={() =>
                                  void h.pickOpenPath("zip").then((p) => {
                                    if (p) changePath("zip", p);
                                  })
                                }
                              >
                                {c.choose}
                              </Button>
                            ) : null}
                          </div>
                        </Field>
                        <Field label={c.targetDir}>
                          <div className="row">
                            <input
                              aria-label={c.targetDir}
                              data-testid="storage-import-target"
                              value={targetDir}
                              disabled={importLocked}
                              onChange={(e) => changePath("directory", e.target.value)}
                            />
                            {h?.pickOpenPath ? (
                              <Button
                                disabled={importLocked}
                                onClick={() =>
                                  void h.pickOpenPath("directory").then((p) => {
                                    if (p) changePath("directory", p);
                                  })
                                }
                              >
                                {c.choose}
                              </Button>
                            ) : null}
                            <Button
                              icon={Upload}
                              onClick={() => void doImport()}
                              disabled={busy !== null || previousImport || !zipPath.trim() || !targetDir.trim()}
                              loading={busy === "import"}
                              data-testid="storage-import"
                            >
                              {c.import}
                            </Button>
                          </div>
                        </Field>
                        {previousImport && !busy && (
                          <Button onClick={() => void checkPackage("import")}>核对原导入</Button>
                        )}
                        {packageOperation?.engine === engine && packageOperation.kind === "import" && (
                          <>
                            {progressSupported && <PackageTransferProgress value={pkgProgress} kind="import" />}
                            <Button variant="ghost" onClick={cancelPackage}>
                              取消等待导入
                            </Button>
                          </>
                        )}
                        {imported ? (
                          <div role="status" data-testid="storage-import-result" className="hu-hint-text">
                            <p>{c.imported(imported.targetDir, imported.files)}</p>
                            {imported.knowledge?.warning && <p>{imported.knowledge.warning}</p>}
                          </div>
                        ) : null}
                      </SettingsGroup>

                      <SettingsGroup title={c.backupTitle}>
                        <p>{c.backupNote}</p>
                      </SettingsGroup>
                    </div>
                  ))}
                {tab === "rules" ? (
                  <SettingsGroup title="文件保存与清理">
                    <table className="hu-table shell-storage-rules" data-testid="storage-rules">
                      <thead>
                        <tr>
                          <th>类别</th>
                          <th>例子</th>
                          <th>位置</th>
                          <th>可删除</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.rules.map(([a, b, c2, d]) => (
                          <tr key={a}>
                            <td>
                              <strong>{a}</strong>
                            </td>
                            <td>{b}</td>
                            <td>
                              <code>{c2}</code>
                            </td>
                            <td>{d}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </SettingsGroup>
                ) : null}
              </>
            ),
          },
        ]}
      />
    </div>
  );
}

/** 文件结构：按领域筛选 + 路径搜索 + 只读原文预览（复制内容、在文件管理器中显示）。 */
