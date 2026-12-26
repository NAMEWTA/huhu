import { ContentButton } from "@huhu/ui/controls";
import { Button, FileIcon } from "@huhu/ui";
import type { VaultListEntry, VaultListOutput } from "@huhu/contracts";
import { useEngine } from "@huhu/workbench";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FileInspector } from "./FileChrome.js";
import { IMAGE_LIMIT, IMAGE_MIME, chooseViewer, humanSize, limitLabel } from "./dispatch.js";
import { useImageUrl } from "./useImageSource.js";
import { imageBlob, rememberImage, forgetImage, recallImage, useImageRevision } from "./image-handoff.js";
import { v } from "./strings.js";

/** 缩略图只读不大的文件；更大的图保留占位，点开后走详情的同一条读取路径。 */
export const THUMBNAIL_LIMIT = 2 * 1024 * 1024;
const THUMBNAIL_COUNT = 60;

interface CatalogEntry {
  path: string;
  name: string;
  size: number;
  mtimeMs: number;
  /** 超过查看器大小上限：只显示说明，不读取、不打开。 */
  tooLarge: boolean;
}

type Listing = { key: string; entries: CatalogEntry[] } | { key: string; error: string };
type Thumbnail = { image: Blob } | { failed: true };
function ThumbnailImage({ image, alt, fail }: { image: Blob; alt: string; fail(): void }) {
  const src = useImageUrl(image);
  return src ? <img src={src} alt={alt} onError={fail} /> : null;
}

function asEntry(entry: VaultListEntry): CatalogEntry | null {
  if (entry.kind !== "file" || entry.protected) return null;
  const size = entry.size ?? 0;
  const choice = chooseViewer(entry.path, size);
  if (choice.kind === "image")
    return { path: entry.path, name: entry.name, size, mtimeMs: entry.mtimeMs ?? 0, tooLarge: false };
  if (choice.kind === "unknown" && choice.reason === "too-large" && choice.ext in IMAGE_MIME)
    return { path: entry.path, name: entry.name, size, mtimeMs: entry.mtimeMs ?? 0, tooLarge: true };
  return null;
}

/**
 * 同目录图片目录：每张可读取的图一块缩略图，点开进入详情。条目以 Vault 相对路径为文件身份。
 * 列目录与读缩略图的异步结果都按「目录 + Vault」校验，切库或离开后旧结果一律丢弃。
 */
export function ImageCatalog({
  dir,
  currentPath,
  focusPath,
  onFocused,
  onOpen,
}: {
  dir: string;
  currentPath: string;
  /** 列表出现后把焦点交给这张图的缩略图（只一次，随后调用 onFocused）。 */
  focusPath?: string | undefined;
  onFocused(): void;
  onOpen(entry: { path: string; size: number; mtimeMs: number }, image: HTMLImageElement | null): void;
}) {
  const engine = useEngine();
  const inspector = useContext(FileInspector);
  const [attempt, setAttempt] = useState(0);
  const { revision, signal: boundary } = useImageRevision(engine, dir, true);
  const key = JSON.stringify([engine.connectionGeneration, dir, revision, attempt]);
  const [listing, setListing] = useState<Listing | null>(null);
  const [thumbnails, setThumbnails] = useState<Record<string, Thumbnail>>({});
  const root = useRef<HTMLDivElement>(null);
  const current = listing?.key === key ? listing : null;
  const entries = current && "entries" in current ? current.entries : null;

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, boundary]);
    setThumbnails({});
    const read = async () => {
      if (signal.aborted) return;
      const found: CatalogEntry[] = [];
      const cursors = new Set<string>();
      let cursor: string | undefined;
      do {
        const page = await engine.call<VaultListOutput>("vault.list", { dir, cursor }, { signal });
        if (signal.aborted) return;
        for (const entry of page.entries) {
          const item = asEntry(entry);
          if (item) found.push(item);
        }
        cursor = page.nextCursor;
        if (cursor) {
          if (cursors.has(cursor)) throw new Error("目录读取游标重复，请重试。");
          cursors.add(cursor);
        }
      } while (cursor);
      if (!signal.aborted)
        setListing({
          key,
          entries: found.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN", { numeric: true })),
        });
    };
    void read().catch((error: unknown) => {
      if (!signal.aborted) setListing({ key, error: error instanceof Error ? error.message : String(error) });
    });
    return () => controller.abort();
  }, [engine, dir, key, boundary]);

  useLayoutEffect(() => {
    if (!entries) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, boundary]);
    const load = async () => {
      for (const entry of entries.slice(0, THUMBNAIL_COUNT)) {
        if (signal.aborted) return;
        if (entry.tooLarge || entry.size > THUMBNAIL_LIMIT || entry.size > IMAGE_LIMIT) continue;
        const ext = entry.name.split(".").at(-1)?.toLowerCase() ?? "";
        let thumbnail: Thumbnail;
        const previousImage = recallImage(engine, entry.path, entry.size, entry.mtimeMs);
        try {
          const { base64 } = await engine.call<{ base64: string }>(
            "vault.readBinary",
            { path: entry.path },
            { signal },
          );
          if (signal.aborted) return;
          const image = imageBlob(ext, base64);
          rememberImage(engine, entry.path, entry.size, entry.mtimeMs, image);
          thumbnail = { image };
        } catch {
          if (signal.aborted) return;
          forgetImage(engine, entry.path, entry.size, entry.mtimeMs, previousImage);
          thumbnail = { failed: true };
        }
        setThumbnails((previous) => ({ ...previous, [entry.path]: thumbnail }));
      }
    };
    void load();
    return () => controller.abort();
  }, [engine, entries, boundary]);

  useEffect(() => {
    if (!focusPath || !entries) return;
    const tile = [...(root.current?.querySelectorAll<HTMLButtonElement>("[data-image-tile]") ?? [])].find(
      (item) => item.dataset.imagePath === focusPath,
    );
    if (tile) {
      tile.focus();
      onFocused();
    }
  }, [focusPath, entries, onFocused]);

  return (
    <div ref={root} className="notes-image-catalog" data-testid="image-catalog">
      <div className="notes-image-catalog-heading">
        <h2 title={dir}>{v.catalogTitle(dir)}</h2>
        {inspector}
      </div>
      {current && "error" in current ? (
        <div>
          <p role="alert" className="hu-field-error">
            {v.catalogLoadFailed(current.error)}
          </p>
          <Button onClick={() => setAttempt((n) => n + 1)}>{v.retryImage}</Button>
        </div>
      ) : !entries ? (
        <p role="status" className="hu-hint-text">
          {v.reading}
        </p>
      ) : entries.length === 0 ? (
        <p className="hu-hint-text">{v.catalogEmpty}</p>
      ) : (
        <ul className="notes-image-grid">
          {entries.map((entry, index) => {
            const thumbnail = thumbnails[entry.path];
            // 只有前 THUMBNAIL_COUNT 张、且不超过缩略图上限的图会被读取；其余的明确标为无缩略图，而不是永远停在「读取中」。
            const skipped = index >= THUMBNAIL_COUNT || entry.size > THUMBNAIL_LIMIT || entry.size > IMAGE_LIMIT;
            return (
              <li key={entry.path}>
                <ContentButton
                  variant="card"
                  data-image-tile=""
                  data-image-path={entry.path}
                  aria-current={entry.path === currentPath ? "true" : undefined}
                  aria-disabled={entry.tooLarge || undefined}
                  onClick={(event) => {
                    if (entry.tooLarge) return;
                    onOpen(entry, event.currentTarget.querySelector("img"));
                  }}
                >
                  {thumbnail && "image" in thumbnail ? (
                    <ThumbnailImage
                      image={thumbnail.image}
                      alt={entry.name}
                      fail={() => {
                        forgetImage(engine, entry.path, entry.size, entry.mtimeMs, thumbnail.image);
                        setThumbnails((previous) =>
                          previous[entry.path] === thumbnail
                            ? { ...previous, [entry.path]: { failed: true } }
                            : previous,
                        );
                      }}
                    />
                  ) : (
                    <span className="notes-image-placeholder">
                      <FileIcon name={entry.name} size={28} />
                      <small>
                        {entry.tooLarge
                          ? v.imageTooLarge(limitLabel(entry.name.split(".").at(-1)?.toLowerCase() ?? ""))
                          : thumbnail
                            ? v.thumbnailFailed
                            : skipped
                              ? v.noThumbnail
                              : v.reading}
                      </small>
                    </span>
                  )}
                  <span className="notes-image-caption">
                    <span>{entry.name}</span>
                    <small>{humanSize(entry.size)}</small>
                  </span>
                </ContentButton>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
