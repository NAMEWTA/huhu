import "./date-format-samples.css";
import { ContentButton } from "@huhu/ui/controls";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  CopyFeedbackButton,
  SettingsGroup,
  SettingsRow,
  Badge,
  Button,
  ChoiceSwitch,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  Field,
  IconButton,
  SearchBox,
  Segmented,
  Select,
} from "@huhu/ui";
import {
  Braces,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Folder,
  FolderOpen,
  PackageOpen,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  ChevronRight,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCapability, useDiscoveredCapabilities, useEngine, useQueryClient } from "../engine-client/react.js";
import { CapabilityError, randomUuidV4 } from "../engine-client/client.js";
import {
  PackageTransferProgress,
  usePackageTransferProgress,
  type PackageTransferOperation,
} from "./PackageTransferProgress.js";
import { useWorkbenchTimeZone } from "./WorkbenchTimeZone.js";
import { t } from "../i18n/zh-CN.js";
import { BrowserPackages } from "./BrowserPackages.js";
import { useSettingsData } from "./settings-data.js";
import { host } from "./host.js";
import "./storage.css";

interface Info {
  name?: string;
  counts: Record<string, number>;
  indexing: boolean;
  readOnly: boolean;
}
interface Exported {
  path: string;
  size: number;
  sha256: string;
  files: number;
}
interface ManagedFile {
  path: string;
  domain: string;
  size: number;
  mtimeMs: number;
}
type PackageRun = { operation: PackageTransferOperation; controller: AbortController };
type StorageTab = "files" | "index" | "export" | "rules";
const DOMAIN_NAMES: Record<string, string> = {
  notes: "笔记",
  tasks: "任务",
  archives: "档案",
  automations: "自动化",
  runs: "运行记录",
  comments: "批注",
  config: "配置",
};
const RULES: [string, string, string, string][] = [
  ["文件", "笔记、档案、附件", "资料库内", "需保留"],
  ["记录", "任务、收件项、自动化计划、运行结果、批注", "对应的资料库目录", "需保留"],
  ["设置", "插件、访问权限、工作空间、远程主机", ".huhu/", "需保留"],
  ["秘密", "保险箱条目值", ".huhu/safe/sealed/（密文）", "需保留，使用主密码解锁"],
  ["恢复文件", "操作备份、草稿、运行和提醒记录", ".huhu/operations/ · drafts/ · automations/", "需保留"],
  ["文件历史", "之前的文件版本", ".huhu/history/git/", "可在设置中清理"],
  ["本机运行记录", "会话和运行日志", ".huhu/runtime/", "应用关闭后可删除，但会失去可恢复的会话"],
  ["缓存", "缩略图、可重建数据", ".huhu/cache/", "是"],
  ["界面状态", "打开的标签、面板宽度、选中项", ".huhu/ui/state.json", "是"],
];
interface Imported {
  vaultId: string;
  files: number;
  targetDir: string;
  knowledge?: { warning?: string };
}

const fmtSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

/** 设置 → 数据与存储：索引重建（可取消，取消后旧索引继续使用）、导出受管数据包、导入数据包到新目录。 */
export function StoragePage() {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const qc = useQueryClient();
  const discovered = useDiscoveredCapabilities();
  const progressSupported =
    !discovered.isError && discovered.data?.some((entry) => entry.name === "vault.packageProgress") === true;
  const [packageOperation, setPackageOperation] = useState<PackageTransferOperation>();
  const pkgProgress = usePackageTransferProgress(engine, progressSupported, packageOperation);
  const packageRun = useRef<PackageRun | null>(null);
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
  const [busy, setBusy] = useState<"reindex" | "export" | "import" | "clear" | null>(null);
  const reindexRun = useRef(0);
  const [cancelling, setCancelling] = useState(false);
  const cancelClear = useRef<HTMLButtonElement>(null);
  const exporting = useRef(false);
  const promptRun = useRef<{ engine: typeof engine } | null>(null);
  const [promptSaving, setPromptSaving] = useState<typeof promptRun.current>(null);
  useEffect(() => {
    mounted.current = true;
    exporting.current = false;
    promptRun.current = null;
    setPromptSaving(null);
    setPackageOperation(undefined);
    setExported(null);
    setImported(null);
    setMsg((previous) =>
      previous?.testid === "storage-export-msg" || previous?.testid === "storage-import-msg" ? null : previous,
    );
    setBusy((previous) => (previous === "export" || previous === "import" ? null : previous));
    return () => {
      // Do not claim an abandoned durable package operation has been reversed.
      // Leaving this view merely detaches its display from the original caller.
      mounted.current = false;
      packageRun.current = null;
      promptRun.current = null;
    };
  }, [engine]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string; testid: string } | null>(null);
  const [exported, setExported] = useState<Exported | null>(null);
  const [imported, setImported] = useState<Imported | null>(null);
  const [attachments, setAttachments] = useState(true);
  const [purpose, setPurpose] = useState<"backup" | "share">("backup");
  const [zipPath, setZipPath] = useState("");
  const [targetDir, setTargetDir] = useState("");
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const fail = (e: unknown, testid: string) =>
    setMsg({ kind: "error", text: e instanceof Error ? e.message : String(e), testid });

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
  function beginPackage(kind: "export" | "import") {
    const controller = new AbortController();
    const operation: PackageTransferOperation = {
      engine,
      operationId: randomUuidV4(),
      kind,
      signal: controller.signal,
    };
    const run = { operation, controller };
    packageRun.current = run;
    setPackageOperation(operation);
    return run;
  }
  const currentPackage = (run: PackageRun) =>
    mounted.current && viewEngine.current === engine && packageRun.current === run;
  function finishPackage(run: PackageRun) {
    if (!currentPackage(run)) return;
    packageRun.current = null;
    setPackageOperation(undefined);
    setBusy(null);
  }
  function cancelPackage() {
    const run = packageRun.current;
    if (!run) return;
    run.controller.abort();
    setPackageOperation(undefined);
  }
  function packageFailure(e: unknown, run: PackageRun, testid: string) {
    if (!currentPackage(run)) return;
    const unknown = e instanceof CapabilityError && e.details?.["outcome"] === "unknown";
    const message = e instanceof Error ? e.message : String(e);
    setMsg({
      kind: "error",
      testid,
      text: run.controller.signal.aborted
        ? "请求已取消。已发表的包或已完成的恢复可能仍存在，请核对原目标后再试。"
        : unknown
          ? message + " 操作结果未知，请核对原目标后再试。"
          : message,
    });
  }
  async function doExport() {
    if (busy || exporting.current || packageRun.current || !h?.pickSavePath) return;
    exporting.current = true;
    setBusy("export");
    setMsg(null);
    setExported(null);
    let run: PackageRun | undefined;
    try {
      const dest = await h.pickSavePath(`HUHU-${new Date().toISOString().slice(0, 10)}.zip`);
      if (!dest || !mounted.current || viewEngine.current !== engine) return;
      run = beginPackage("export");
      const result = await engine.call<Exported>(
        "vault.exportPackage",
        { dest, includeAttachments: attachments, purpose },
        {
          write: true,
          signal: run.controller.signal,
          idempotencyKey: run.operation.operationId,
        },
      );
      if (currentPackage(run)) setExported(result);
    } catch (e) {
      if (run) packageFailure(e, run, "storage-export-msg");
      else if (mounted.current && viewEngine.current === engine) fail(e, "storage-export-msg");
    } finally {
      if (mounted.current && viewEngine.current === engine) {
        exporting.current = false;
        if (run) finishPackage(run);
        else setBusy(null);
      }
    }
  }
  async function doImport() {
    if (busy || packageRun.current) return;
    setBusy("import");
    setMsg(null);
    setImported(null);
    const run = beginPackage("import");
    try {
      const result = await engine.call<Imported>(
        "vault.importPackage",
        { zipPath: zipPath.trim(), targetDir: targetDir.trim() },
        {
          write: true,
          signal: run.controller.signal,
          idempotencyKey: run.operation.operationId,
        },
      );
      if (currentPackage(run)) setImported(result);
    } catch (e) {
      packageFailure(e, run, "storage-import-msg");
    } finally {
      finishPackage(run);
    }
  }
  const h = host();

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
          <p>笔记、任务和设置保存在资料库内。搜索索引可从原文件重建。</p>
        </div>
        <div className="shell-storage-metrics">
          <div>
            <strong data-testid="storage-metric-files">{listed?.files.length ?? "—"}</strong>
            <span>已列出的受管文件</span>
          </div>
          <div>
            <strong>{listed ? fmtSize(listed.files.reduce((n, f) => n + f.size, 0)) : "—"}</strong>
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
                  <FileBrowser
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
                      <div className="row">
                        <Button
                          icon={RefreshCw}
                          onClick={() => void reindex()}
                          disabled={busy !== null || info.data.indexing}
                          loading={busy === "reindex"}
                          data-testid="storage-reindex"
                        >
                          {c.reindex}
                        </Button>
                        {indexing ? (
                          <Button
                            loading={cancelling}
                            onClick={() => void cancelReindex()}
                            data-testid="storage-reindex-cancel"
                          >
                            {c.cancel}
                          </Button>
                        ) : null}
                        <Button
                          disabled={busy !== null || indexing || info.data.readOnly}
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
                      open={confirmClear}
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
                    <BrowserPackages readOnly={info.data.readOnly} />
                  ) : (
                    <div className="hu-settings-stack">
                      <SettingsGroup title={c.exportTitle}>
                        <p>{c.exportNote}</p>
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
                            <p>只导出密文，解锁仍需原主密码；HUHU 不保存明文凭据。</p>
                          </div>
                        </div>
                        <Segmented<"backup" | "share">
                          label="导出用途"
                          value={purpose}
                          onChange={setPurpose}
                          options={[
                            { value: "backup", label: "本机备份" },
                            { value: "share", label: "对外分享" },
                          ]}
                        />
                        {purpose === "share" && (
                          <p>仅导出允许分享的当前知识内容，去掉知识治理、受管版本和受遗忘限制的原文。</p>
                        )}
                        <SettingsRow title={c.attachments}>
                          <ChoiceSwitch checked={attachments} onChange={setAttachments} label={c.attachments} />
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
                          disabled={busy !== null || !h?.pickSavePath}
                          loading={busy === "export"}
                          data-testid="storage-export"
                        >
                          导出数据包
                        </Button>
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
                                {fmtSize(exported.size)}（{c.files(exported.files)}）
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
                              onChange={(e) => setZipPath(e.target.value)}
                            />
                            {h?.pickOpenPath ? (
                              <Button
                                onClick={() =>
                                  void h.pickOpenPath("zip").then((p) => {
                                    if (p) setZipPath(p);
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
                              onChange={(e) => setTargetDir(e.target.value)}
                            />
                            {h?.pickOpenPath ? (
                              <Button
                                onClick={() =>
                                  void h.pickOpenPath("directory").then((p) => {
                                    if (p) setTargetDir(p);
                                  })
                                }
                              >
                                {c.choose}
                              </Button>
                            ) : null}
                            <Button
                              icon={Upload}
                              onClick={() => void doImport()}
                              disabled={busy !== null || !zipPath.trim() || !targetDir.trim()}
                              loading={busy === "import"}
                              data-testid="storage-import"
                            >
                              {c.import}
                            </Button>
                          </div>
                        </Field>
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
                        {RULES.map(([a, b, c2, d]) => (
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
function FileBrowser({
  files,
  loading,
  error,
  retry,
}: {
  files: ManagedFile[];
  loading: boolean;
  error: string | null;
  retry(): void;
}) {
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const byDomain = useMemo(() => {
    const m: Record<string, number> = {};
    for (const f of files) m[f.domain] = (m[f.domain] ?? 0) + 1;
    return m;
  }, [files]);
  const visible = useMemo(
    () =>
      files.filter(
        (f) =>
          (domain === "all" || f.domain === domain) &&
          (query.trim() === "" || f.path.toLowerCase().includes(query.trim().toLowerCase())),
      ),
    [files, domain, query],
  );
  const current = files.find((f) => f.path === selected) ?? null;
  return (
    <section className="hu-storage-browser hu-panel-frame" data-testid="storage-browser">
      <header>
        <SearchBox value={query} onChange={setQuery} placeholder="搜索路径或文件名…" />
        <Select
          aria-label="按领域筛选文件"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          data-testid="storage-domain"
        >
          <option value="all">全部领域 · {files.length} 个文件</option>
          {Object.entries(byDomain).map(([id, n]) => (
            <option key={id} value={id}>
              {DOMAIN_NAMES[id] ?? id} · {n}
            </option>
          ))}
        </Select>
        <Badge>{visible.length} 项</Badge>
      </header>
      {error ? (
        <div role="alert" className="hu-callout danger">
          <p>{error}</p>
          <Button onClick={retry}>重试读取文件列表</Button>
        </div>
      ) : null}
      <div className="shell-storage-file-panes">
        <div className="shell-storage-file-list" aria-label="Vault 受管文件">
          {loading ? <p className="hu-hint-text">{t.loading}</p> : null}
          {!error && !loading && visible.length === 0 ? (
            <EmptyState
              icon={Search}
              title="没有匹配的文件"
              hint="尝试其他路径或切换领域。"
              action={
                <Button
                  onClick={() => {
                    setQuery("");
                    setDomain("all");
                  }}
                >
                  清除筛选
                </Button>
              }
            />
          ) : null}
          {visible.slice(0, 500).map((f) => (
            <ContentButton
              key={f.path}
              variant="navigation"
              aria-current={selected === f.path || undefined}
              data-testid="storage-file"
              onClick={() => setSelected(f.path)}
            >
              {f.path.endsWith(".json") ? <Braces size={15} aria-hidden /> : <FileText size={15} aria-hidden />}
              <span>
                <strong>{f.path.split("/").at(-1)}</strong>
                <small>{f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "Vault 根目录"}</small>
              </span>
              <ChevronRight size={13} aria-hidden />
            </ContentButton>
          ))}
          {visible.length > 500 ? <p className="hu-hint-text">只显示前 500 项，请缩小筛选范围。</p> : null}
        </div>
        <div className="shell-storage-file-preview">
          {current ? <FilePreview file={current} /> : <EmptyState icon={FileText} title="选择文件查看内容" />}
        </div>
      </div>
      <footer className="shell-storage-browser-foot">
        这里展示 HUHU 管理的 Markdown 与 JSON 文件（只读）。附件、未知文件、运行状态、历史仓库和保险箱密文不在此列出。
      </footer>
    </section>
  );
}

function FilePreview({ file }: { file: ManagedFile }) {
  const content = useCapability<{ text: string }>("vault.readFile", { path: file.path });
  const h = host();
  const text = content.data?.text ?? "";
  return (
    <>
      <div className="shell-storage-preview-head">
        <code title={file.path} tabIndex={0}>
          {file.path}
        </code>
        <div className="row">
          <CopyFeedbackButton
            label="复制文件内容"
            disabled={!content.data || content.isError}
            value={text}
            writeText={h?.copyText}
            successMessage="已复制文件内容。"
          />
          {h?.openVaultFile ? (
            <IconButton
              icon={FolderOpen}
              label="在文件管理器中显示"
              data-testid="storage-reveal"
              onClick={() => void h.openVaultFile?.(file.path, true)}
            />
          ) : null}
        </div>
      </div>
      {content.isError ? (
        <div role="alert" className="hu-callout danger">
          <p>{content.error instanceof Error ? content.error.message : String(content.error)}</p>
          <Button onClick={() => void content.refetch()}>重试读取文件内容</Button>
        </div>
      ) : (
        <pre tabIndex={0} aria-label="受管文件内容预览" data-testid="storage-preview">
          {content.data ? text : "…"}
        </pre>
      )}
      <footer>
        <Badge>{file.path.endsWith(".json") ? "JSON · 结构化原始数据" : "Markdown · 可读正文"}</Badge>
        <span>{fmtSize(file.size)}</span>
      </footer>
    </>
  );
}
