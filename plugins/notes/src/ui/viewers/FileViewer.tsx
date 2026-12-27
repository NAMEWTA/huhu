import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, FileIcon } from "@huhu/ui";
import { MermaidBlock } from "@huhu/editor";
import type { ProtectedKind, VaultListOutput } from "@huhu/contracts";
import { useWorkbenchTimeZone, useEngine } from "@huhu/workbench";
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from "react";
import "./viewers.css";
import { chooseViewer, humanSize, IMAGE_LIMIT } from "./dispatch.js";
import { FileInspector, FileRevealVault, FileToolbar } from "./FileChrome.js";
import { HtmlView } from "./HtmlPreview.js";
import { ImageView } from "./ImageView.js";
import { UnknownView } from "./UnknownView.js";
import { useImageRevision } from "./image-handoff.js";
import type { ImageOpenIntent } from "./image-origin.js";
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

type KnownFile = ViewerProps & { size: number; mtimeMs: number };

/** 非 Markdown 文件的查看器入口。 */
export function FileViewer(props: KnownFile) {
  const engine = useEngine();
  if (props.size > IMAGE_LIMIT && chooseViewer(props.path, 0).kind === "image") {
    return <OversizedImage key={JSON.stringify([engine.connectionGeneration, props.path])} {...props} />;
  }
  return <ResolvedFileViewer {...props} />;
}

function OversizedImage(props: KnownFile) {
  const engine = useEngine();
  const { signal, revision } = useImageRevision(engine, props.path);
  const { ownsCommands, size, mtimeMs } = props;
  const scope = useMemo(() => ({ signal, ownsCommands, size, mtimeMs }), [signal, ownsCommands, size, mtimeMs]);
  const [request, setRequest] = useState<typeof scope>();
  if (!ownsCommands) return null;
  if (request === scope && !signal.aborted)
    return <UnindexedFileLookup {...props} engine={engine} imageRetry={signal} />;
  // The last lookup may have found a protected file. Losing its scope cannot restore the old index's actions.
  const retry = () => setRequest(scope);
  if (request || revision || signal.aborted)
    return <LookupFailure message={v.cannotOpen} retry={signal.aborted ? undefined : retry} />;
  return <ResolvedFileViewer {...props} onRetryImage={retry} />;
}

function ResolvedFileViewer({
  path,
  size,
  mtimeMs,
  ownsCommands,
  onOpenFile,
  inspector,
  openIntent,
  onRetryImage,
}: KnownFile & { onRetryImage?: (() => void) | undefined }) {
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
            freshRead={!!onRetryImage}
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
            onRetryImage={onRetryImage}
          />
        )}
        {choice.kind === "text" || choice.kind === "json" || choice.kind === "html" ? footer : null}
      </section>
    </FileInspector.Provider>
  );
}

/** 资源索引可能落后于磁盘。打开已知的非 Markdown 路径时，从真实父目录读取元信息。 */
export function UnindexedFileViewer(props: ViewerProps) {
  const engine = useEngine();
  // A return to the same path is a new lookup, not permission to reuse the
  // metadata from an earlier mount or Engine connection.
  return <UnindexedFileLookup key={`${engine.connectionGeneration}\u0000${props.path}`} {...props} engine={engine} />;
}
type UnindexedMetadata = {
  size: number;
  mtimeMs: number;
  protection: ProtectedKind | undefined;
  unavailable: string | undefined;
};
type UnindexedLookup =
  | { attempt: number; kind: "found"; metadata: UnindexedMetadata }
  | { attempt: number; kind: "missing" | "failed" };

function LookupFailure({ message, retry }: { message: string; retry: (() => void) | undefined }) {
  return (
    <section className="hu-empty-state notes-unknown-file" data-testid="file-lookup-error">
      <p className="hu-field-error" role="alert">
        {message}
      </p>
      {retry && <Button onClick={retry}>{v.retryImage}</Button>}
    </section>
  );
}

function UnindexedFileLookup({
  path,
  ownsCommands,
  onOpenFile,
  inspector,
  openIntent,
  engine,
  imageRetry,
}: ViewerProps & { engine: ReturnType<typeof useEngine>; imageRetry?: AbortSignal }) {
  const { zone } = useWorkbenchTimeZone();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<UnindexedLookup>();
  const current = result?.attempt === attempt ? result : undefined;
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    const signal = imageRetry ? AbortSignal.any([controller.signal, imageRetry]) : controller.signal;
    const dir = path.slice(0, Math.max(path.lastIndexOf("/"), 0));
    const agents = path.split("/")[0] === ".agents";
    const read = async () => {
      const cursors = new Set<string>();
      let cursor: string | undefined;
      do {
        // A restored root skill tab retains metadata-only behavior, but
        // must never use the generic protected-directory override.
        const listing = await engine.call<VaultListOutput>(
          "vault.list",
          {
            dir,
            cursor,
            ...(agents ? { purpose: "workbench-files" } : { includeProtected: true }),
          },
          { signal },
        );
        const entry = listing.entries.find((file) => file.path === path && file.kind !== "dir");
        if (!live || signal.aborted) return;
        if (entry) {
          if (
            imageRetry &&
            !entry.protected &&
            (entry.size === undefined || !Number.isSafeInteger(entry.size) || entry.size < 0)
          ) {
            setResult({ attempt, kind: "failed" });
            return;
          }
          if (
            agents &&
            (entry.protected !== "agents" ||
              entry.kind !== "file" ||
              (entry.agentsAccess !== "text" && entry.agentsAccess !== "metadata"))
          ) {
            setResult({ attempt, kind: "failed" });
            return;
          }
          const unavailable = entry.linkTarget?.cycle
            ? "目录符号链接形成循环"
            : entry.kind === "symlink"
              ? "链接目标不在 Vault 内或已失效"
              : undefined;
          setResult({
            attempt,
            kind: "found",
            metadata: {
              size: entry.size ?? 0,
              mtimeMs: entry.mtimeMs ?? 0,
              protection: entry.protected,
              unavailable,
            },
          });
          return;
        }
        cursor = listing.nextCursor;
        if (cursor) {
          if (cursors.has(cursor)) throw new Error("目录读取游标重复");
          cursors.add(cursor);
        }
      } while (live && cursor);
      if (live) setResult({ attempt, kind: "missing" });
    };
    void read().catch(() => {
      if (live && !signal.aborted) setResult({ attempt, kind: "failed" });
    });
    return () => {
      live = false;
      controller.abort();
    };
  }, [engine, path, attempt, imageRetry]);

  if (!current) return <p role="status">{v.reading}</p>;
  if (current.kind !== "found")
    return (
      <LookupFailure
        message={current.kind === "missing" ? v.missing : v.cannotOpen}
        retry={() => setAttempt((value) => value + 1)}
      />
    );
  const { metadata } = current;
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
  const file = {
    path,
    inspector,
    openIntent,
    size: metadata.size,
    mtimeMs: metadata.mtimeMs,
    ownsCommands,
    ...(onOpenFile && { onOpenFile }),
  };
  if (!imageRetry) return <FileViewer {...file} />;
  return (
    <ResolvedFileViewer
      {...file}
      openIntent={openIntent ?? undefined}
      onRetryImage={() => setAttempt((value) => value + 1)}
    />
  );
}
