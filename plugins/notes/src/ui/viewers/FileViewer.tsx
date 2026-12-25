import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { FileIcon } from "@huhu/ui";
import { MermaidBlock } from "@huhu/editor";
import type { ProtectedKind, VaultListOutput } from "@huhu/contracts";
import { useWorkbenchTimeZone, useEngine } from "@huhu/workbench";
import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import "./viewers.css";
import { chooseViewer, humanSize } from "./dispatch.js";
import { FileInspector, FileRevealVault, FileToolbar } from "./FileChrome.js";
import { HtmlView } from "./HtmlPreview.js";
import { ImageView, UnknownView, type ImageOpenIntent } from "./ImageAndUnknown.js";
import { TextFileView } from "./TextFileView.js";
import { v } from "./strings.js";

// PDF.js 与其 worker 只在打开 PDF 时加载（冷启动不付代价）
const PdfView = lazy(() => import("./PdfView.js").then((m) => ({ default: m.PdfView })));

interface ViewerProps {
  path: string;
  ownsCommands: boolean;
  inspector?: ReactNode;
  onOpenFile?: (path: string) => void;
  openIntent?: ImageOpenIntent | null | undefined;
}

/** 非 Markdown 文件的查看器入口。 */
export function FileViewer({
  path,
  size,
  mtimeMs,
  ownsCommands,
  onOpenFile,
  inspector,
  openIntent,
}: ViewerProps & { size: number; mtimeMs: number }) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const choice = chooseViewer(path, size);
  const isMermaid = choice.ext === "mmd" || choice.ext === "mermaid";
  const modified = formatVaultInstant(mtimeMs, zone);
  const footer = (
    <div className="notes-file-metadata">
      <span data-testid="file-size-footer">{humanSize(size)}</span>
      <span className="notes-file-modified" title={modified}>
        {modified}
      </span>
      <FileRevealVault />
    </div>
  );
  return (
    <FileInspector.Provider value={inspector}>
      <section className="notes-document-area notes-doc-container" data-testid="file-card" data-viewer={choice.kind}>
        {choice.kind === "text" || choice.kind === "json" ? (
          <TextFileView
            key={path}
            path={path}
            language={choice.kind}
            {...(isMermaid
              ? {
                  sidecar: (text: string) => (
                    <div style={{ overflow: "auto", maxHeight: "45%", padding: "0 12px" }} data-testid="file-mermaid">
                      <MermaidBlock source={text} />
                    </div>
                  ),
                }
              : {})}
          />
        ) : choice.kind === "html" ? (
          <HtmlView key={path} path={path} />
        ) : choice.kind === "pdf" ? (
          <>
            <FileToolbar path={path} />
            <Suspense
              fallback={
                <p className="hu-hint-text" style={{ margin: 16 }}>
                  {v.reading}
                </p>
              }
            >
              <PdfView path={path} ownsCommands={ownsCommands} footer={footer} />
            </Suspense>
          </>
        ) : choice.kind === "image" ? (
          <ImageView
            key={`${engine.vaultId}\u0000${path}`}
            openIntent={openIntent}
            path={path}
            ext={choice.ext}
            size={size}
            mtimeMs={mtimeMs}
            active={ownsCommands}
            {...(onOpenFile && { onOpenFile })}
          />
        ) : (
          <UnknownView
            path={path}
            size={size}
            mtimeMs={mtimeMs}
            reason={choice.reason ?? "unsupported"}
            ext={choice.ext}
          />
        )}
        {choice.kind === "text" || choice.kind === "json" || choice.kind === "html" ? footer : null}
      </section>
    </FileInspector.Provider>
  );
}

/** 资源索引可能落后于磁盘。打开已知的非 Markdown 路径时，从真实父目录读取元信息。 */
export function UnindexedFileViewer({ path, ownsCommands, onOpenFile, inspector, openIntent }: ViewerProps) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const metadataKey = `${engine.vaultId}\u0000${path}`;
  const [result, setMetadata] = useState<
    | {
        key: string;
        metadata: {
          size: number;
          mtimeMs: number;
          protection: ProtectedKind | undefined;
          unavailable: string | undefined;
        } | null;
      }
    | undefined
  >(undefined);
  const metadata = result?.key === metadataKey ? result.metadata : undefined;
  useEffect(() => {
    let live = true;
    const dir = path.slice(0, Math.max(path.lastIndexOf("/"), 0));
    const read = async () => {
      let cursor: string | undefined;
      do {
        const listing = await engine.call<VaultListOutput>("vault.list", { dir, cursor, includeProtected: true });
        const entry = listing.entries.find((file) => file.path === path && file.kind !== "dir");
        if (entry) {
          if (live) {
            const unavailable = entry.linkTarget?.cycle
              ? "目录符号链接形成循环"
              : entry.kind === "symlink"
                ? "链接目标不在 Vault 内或已失效"
                : undefined;
            setMetadata({
              key: metadataKey,
              metadata: {
                size: entry.size ?? 0,
                mtimeMs: entry.mtimeMs ?? 0,
                protection: entry.protected,
                unavailable,
              },
            });
          }
          return;
        }
        cursor = listing.nextCursor;
      } while (live && cursor);
      if (live) setMetadata({ key: metadataKey, metadata: null });
    };
    void read().catch(() => {
      if (live) setMetadata({ key: metadataKey, metadata: null });
    });
    return () => {
      live = false;
    };
  }, [engine, path, metadataKey]);

  if (!metadata)
    return <p role={metadata === null ? "alert" : "status"}>{metadata === null ? v.missing : v.reading}</p>;
  if (metadata.protection || metadata.unavailable) {
    return (
      <section className="notes-document-area" data-testid="file-card" data-viewer="protected">
        <h3 className="row">
          <FileIcon name={path} />
          {path.split("/").at(-1)}
        </h3>
        <p>{path}</p>
        <p>
          {humanSize(metadata.size)} · {formatVaultInstant(metadata.mtimeMs, zone)}
        </p>
        <p>{metadata.unavailable ?? "受保护的文件仅显示元信息。"}</p>
      </section>
    );
  }
  return (
    <FileViewer
      path={path}
      inspector={inspector}
      openIntent={openIntent}
      size={metadata.size}
      mtimeMs={metadata.mtimeMs}
      ownsCommands={ownsCommands}
      {...(onOpenFile && { onOpenFile })}
    />
  );
}
