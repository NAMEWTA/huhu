import { ContentButton } from "@huhu/ui/controls";
import { Badge, Button, CopyFeedbackButton, EmptyState, IconButton, SearchBox, Select } from "@huhu/ui";
import { Braces, ChevronRight, FileText, Folder, FolderOpen, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useCapability } from "../engine-client/react.js";
import { t } from "../i18n/zh-CN.js";
import { host } from "./host.js";
import {
  formatStorageSize,
  matchingManagedFiles,
  selectedManagedFile,
  type ManagedFile,
  type ManagedFileListing,
} from "./storage-file-projection.js";

const DOMAIN_NAMES: Record<string, string> = {
  notes: "笔记",
  tasks: "任务",
  archives: "档案",
  automations: "自动化",
  runs: "运行记录",
  comments: "批注",
  config: "配置",
};

export function StorageFileSummary({ name, listed }: { name: string; listed: ManagedFileListing | undefined }) {
  return (
    <>
      <section className="shell-storage-ownership hu-card">
        <div className="shell-storage-symbol">
          <Folder size={29} strokeWidth={1.5} aria-hidden />
        </div>
        <div className="hu-flex-fill">
          <div className="row">
            <h2>{name}</h2>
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
    </>
  );
}

export function StorageFileBrowser({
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
  const visible = useMemo(() => matchingManagedFiles(files, domain, query), [files, domain, query]);
  const current = selectedManagedFile(files, selected);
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
        <span>{formatStorageSize(file.size)}</span>
      </footer>
    </>
  );
}
