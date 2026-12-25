import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, Dialog, FileIcon, NativeDisclosureSummary, useMotionPolicy } from "@huhu/ui";
import {
  announceImageArrival,
  awaitImageArrival,
  imageArrivalKey,
  isImageArrivalPending,
  runSharedImageTransition,
  skipSharedImageTransition,
} from "@huhu/ui/image-transition";
import { splitDocument } from "@huhu/vault/markdown";
import { useWorkbenchTimeZone, useCapability, useEngine } from "@huhu/workbench";
import { FolderOpen, Image as ImageIcon } from "lucide-react";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IMAGE_MIME, humanSize, limitLabel, type UnknownReason } from "./dispatch.js";
import { FileInspector, FileRevealVault, ViewerPrimaryFileAction } from "./FileChrome.js";
import { ImageCatalog } from "./ImageCatalog.js";
import { recallImage, rememberImage } from "./image-handoff.js";
import { v } from "./strings.js";
import "./viewers.css";

type ImageRead = { key: string; src: string } | { key: string; error: string };

/**
 * 读取一张图。结果带着「Vault + 路径」的键，键不符（换了图、切了库、已卸载）的旧结果一律丢弃，不会串图。
 * 图以 data: 地址交给 <img>，没有 object URL，也就没有需要释放的句柄。
 * 入口里刚读过的同一文件（路径、大小、修改时间都相同）可以先作为头图，让共享过渡有目标；读取结果仍以这次读取为准。
 */
function useImageSource(
  path: string,
  ext: string,
  size: number,
  mtimeMs: number,
  enabled: boolean,
  attempt: number,
  isCurrent?: () => boolean,
) {
  const engine = useEngine();
  const key = `${engine.vaultId}\u0000${path}\u0000${size}\u0000${mtimeMs}\u0000${attempt}`;
  const [state, setState] = useState<ImageRead | null>(null);
  useEffect(() => {
    if (!enabled || (isCurrent && !isCurrent())) return;
    let alive = true;
    const controller = new AbortController();
    engine
      .call<{ base64: string }>("vault.readBinary", { path }, { signal: controller.signal })
      .then((r) => {
        if (!alive || (isCurrent && !isCurrent())) return;
        const src = `data:${IMAGE_MIME[ext] ?? "application/octet-stream"};base64,${r.base64}`;
        rememberImage(engine.vaultId, path, size, mtimeMs, src);
        setState({ key, src });
      })
      .catch((e: unknown) => {
        if (alive && (!isCurrent || isCurrent())) setState({ key, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [engine, path, ext, key, size, mtimeMs, enabled, isCurrent]);
  const current = state?.key === key ? state : null;
  const src = current
    ? "src" in current
      ? current.src
      : undefined
    : attempt === 0 && !isCurrent
      ? recallImage(engine.vaultId, path, size, mtimeMs)
      : undefined;
  return { src, error: current && "error" in current ? current.error : undefined };
}

const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/** A navigation intent is scoped to the actual locally selected Vault and file, not to a metadata refresh. */
export interface ImageOpenIntent {
  vaultId: string;
  path: string;
  serial: number;
  origin: HTMLElement | null;
  presentation?: "detail" | "catalog";
  consume: () => boolean;
}

const NARROW_IMAGE_QUERY = "(max-width: 680px)";
function availableOrigin(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el?.isConnected || el === el.ownerDocument.body || el === el.ownerDocument.documentElement) return false;
  let node: Element | null = el;
  while (node) {
    if (node.matches("[hidden], [inert], [aria-hidden='true'], :disabled")) return false;
    const root = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return true;
}

type TreeImageOrigin = { owner: HTMLElement; path: string };

const composedParent = (node: Element): Element | null => {
  const root = node.getRootNode();
  return node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
};

type DocumentScrollOrigin = {
  origin: HTMLElement;
  editor: Element;
  owner: HTMLElement;
  note: Element;
  module: Element;
};

/** The document's existing real editor scroll container, not the viewer or a global matching selector. */
function documentScrollOrigin(origin: HTMLElement | null): DocumentScrollOrigin | null {
  // Capture identity, never a scroll position or permission to focus. The
  // resource menu can still own the top layer and temporarily hide the source
  // while this viewer mounts. Its interactive eligibility is checked at close.
  if (!origin?.isConnected) return null;
  let editor: Element | undefined;
  let owner: HTMLElement | undefined;
  let note: Element | undefined;
  for (let node: Element | null = origin; node; node = composedParent(node)) {
    if (!editor && node.matches(".ProseMirror, .cm-content")) editor = node;
    else if (editor && !owner && node instanceof HTMLElement && node.matches('[data-testid="editor-scroll-container"]'))
      owner = node;
    else if (owner && !note && node.matches('[data-testid="note-document"]')) note = node;
    else if (editor && owner && note && node.matches('[data-testid="notes-module"]'))
      return { origin, editor, owner, note, module: node };
  }
  return null;
}

function sameDocumentScrollOrigin(previous: DocumentScrollOrigin): boolean {
  if (!availableOrigin(previous.origin)) return false;
  const now = documentScrollOrigin(previous.origin);
  return (
    now?.editor === previous.editor &&
    now.owner === previous.owner &&
    now.note === previous.note &&
    now.module === previous.module
  );
}

/** Capture only a genuine current file tree row, not a generic invoker or document overlay. */
function captureTreeImageOrigin(origin: HTMLElement | null, path: string): TreeImageOrigin | null {
  let row = false;
  let resourceTree = false;
  for (let node: Element | null = origin; node; node = composedParent(node)) {
    if (node.matches('[role="treeitem"][data-item-type="file"][data-item-path]')) {
      if (node.getAttribute("data-item-path") !== path) return null;
      row = true;
    }
    if (row && node.matches('[data-testid="notes-resource-tree"]')) resourceTree = true;
    if (resourceTree && node instanceof HTMLElement && node.matches('[data-testid="notes-module"]'))
      return { owner: node, path };
  }
  return null;
}

/** The wide tree can be remounted as a different surface after a narrow drawer.
 * Resolve only this same file in this same captured Notes owner, never a global
 * matching basename, a hidden row, or an unverified DOM-recycled path.
 */
function findTreeImageOrigin(origin: TreeImageOrigin): HTMLElement | null {
  if (!availableOrigin(origin.owner)) return null;
  const matches = new Set<HTMLElement>();
  const scan = (scope: ParentNode) => {
    for (const item of scope.querySelectorAll<HTMLElement>(
      '[role="treeitem"][data-item-type="file"][data-item-path]',
    )) {
      if (item.dataset.itemPath === origin.path && availableOrigin(item)) matches.add(item);
    }
    for (const host of scope.querySelectorAll<HTMLElement>("*")) {
      if (host.shadowRoot) scan(host.shadowRoot);
    }
  };
  for (const tree of origin.owner.querySelectorAll<HTMLElement>('[data-testid="notes-resource-tree"]')) {
    if (!availableOrigin(tree)) continue;
    scan(tree);
    if (tree.shadowRoot) scan(tree.shadowRoot);
  }
  return matches.size === 1 ? [...matches][0]! : null;
}

/** Direct native image viewer. The directory remains the ordinary return route; zoom is never a second modal. */
export function ImageView({
  path,
  ext,
  size,
  mtimeMs,
  onOpenFile,
  openIntent,
  overlay,
  active = true,
}: {
  path: string;
  ext: string;
  size: number;
  mtimeMs: number;
  onOpenFile?: (path: string) => void;
  openIntent?: ImageOpenIntent | null | undefined;
  overlay?: {
    origin: HTMLElement | null;
    restoreFocus?: (() => boolean) | undefined;
    isCurrent(): boolean;
    canRead(): boolean;
    onBeginClose(): boolean;
    onDismiss(): void;
    onCatalog(): void;
  };
  active?: boolean;
}) {
  const { reduced } = useMotionPolicy();
  const name = path.split("/").at(-1) ?? path;
  const dir = parentOf(path);
  const [mode, setMode] = useState<"idle" | "detail" | "catalog">(openIntent === undefined ? "detail" : "idle");
  const [attempt, setAttempt] = useState(0);
  const [catalogMounted, setCatalogMounted] = useState(false);
  const [focusTile, setFocusTile] = useState<string | undefined>();
  const [original, setOriginal] = useState(false);
  const [compact, setCompact] = useState(
    () => typeof matchMedia !== "undefined" && matchMedia(NARROW_IMAGE_QUERY).matches,
  );
  const [infoExpanded, setInfoExpanded] = useState(!compact);
  const engine = useEngine();
  const vaultId = engine.vaultId;
  const { src, error } = useImageSource(
    path,
    ext,
    size,
    mtimeMs,
    active && mode === "detail",
    attempt,
    overlay?.canRead,
  );
  const identity = `${vaultId}\u0000${path}\u0000${size}\u0000${mtimeMs}`;
  const [dimensions, setDimensions] = useState<{ key: string; src: string; width: number; height: number }>();
  const [broken, setBroken] = useState<{ key: string; src: string } | null>(null);
  const decodeFailed = Boolean(src) && broken?.key === identity && broken.src === src;
  const decodedDimensions =
    dimensions?.key === identity && dimensions.src === src && !decodeFailed ? dimensions : undefined;
  const surface = useRef<HTMLDivElement>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(overlay?.origin ?? null);
  const [documentScroll] = useState(() => (overlay ? documentScrollOrigin(overlay.origin) : null));
  const treeOrigin = useRef<TreeImageOrigin | null>(null);
  const overlayAction = useRef<{ kind: "dismiss" | "catalog" } | { kind: "related"; path: string }>({
    kind: "dismiss",
  });
  const seenIntent = useRef<{ vaultId: string; path: string; serial: number } | undefined>(undefined);
  const previousActive = useRef(active);
  const preferCatalog = useRef(false);

  useEffect(() => {
    if (typeof matchMedia === "undefined") return;
    const media = matchMedia(NARROW_IMAGE_QUERY);
    const update = () => {
      setCompact(media.matches);
      setInfoExpanded(!media.matches);
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (reduced) skipSharedImageTransition();
  }, [reduced]);

  useLayoutEffect(() => {
    const becameActive = active && !previousActive.current;
    previousActive.current = active;
    if (!active) return;
    const valid = openIntent?.vaultId === vaultId && openIntent.path === path;
    const earlier = seenIntent.current;
    if (
      valid &&
      (!earlier || earlier.vaultId !== vaultId || earlier.path !== path || earlier.serial !== openIntent.serial)
    ) {
      seenIntent.current = { vaultId, path, serial: openIntent.serial };
      if (!openIntent.consume()) return;
      origin.current = openIntent.origin;
      treeOrigin.current = captureTreeImageOrigin(openIntent.origin, path);
      preferCatalog.current = false;
      setFocusTile(undefined);
      setOriginal(false);
      if (openIntent.presentation === "catalog") {
        setCatalogMounted(true);
        setFocusTile(path);
        setMode("catalog");
      } else setMode("detail");
    } else if (becameActive && mode === "detail") {
      // A preserved detail will be presented only while its own workbench pane is active.
      setOriginal(false);
    }
  }, [active, openIntent, vaultId, path, mode]);

  const cover = () => surface.current?.querySelector<HTMLImageElement>("img[data-image-cover]") ?? null;
  const tile = () =>
    [...(catalog.current?.querySelectorAll<HTMLButtonElement>("[data-image-tile]") ?? [])].find(
      (item) => item.dataset.imagePath === path,
    ) ?? null;

  useLayoutEffect(() => {
    if (!active) return;
    if (mode === "detail") {
      const key = imageArrivalKey("detail", vaultId, path);
      // A loading viewer may be focused before its exact image can participate in a shared handoff.
      if (!cover() && !error && !decodeFailed && isImageArrivalPending(key)) return;
      if (announceImageArrival(key, cover())) surface.current?.focus({ preventScroll: true });
    } else if (mode === "catalog") {
      const button = tile();
      announceImageArrival(imageArrivalKey("tile", vaultId, path), button?.querySelector("img") ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, mode, path, vaultId, src, error, decodeFailed]);

  const showCatalog = (explicit: boolean) => {
    if (mode !== "detail") return;
    if (overlay) {
      if (!overlay.onBeginClose()) return;
      overlayAction.current = { kind: explicit ? "catalog" : "dismiss" };
      setMode("idle");
      return;
    }
    preferCatalog.current = explicit;
    setCatalogMounted(true);
    setFocusTile(undefined);
    runSharedImageTransition({
      source: cover(),
      reduced,
      update: async () => {
        const arrived = awaitImageArrival(imageArrivalKey("tile", vaultId, path));
        setMode("catalog");
        return arrived;
      },
    });
  };
  const resolveOriginalFocus = () => {
    const logical = treeOrigin.current;
    if (!logical) return availableOrigin(origin.current) ? origin.current : null;
    const direct = captureTreeImageOrigin(origin.current, logical.path);
    if (direct?.owner === logical.owner && availableOrigin(origin.current)) return origin.current;
    return findTreeImageOrigin(logical);
  };
  const resolveViewerFocus = () => {
    if (overlay && !overlay.isCurrent()) return null;
    if (!preferCatalog.current) {
      const original = resolveOriginalFocus();
      if (original) return original;
    }
    return tile();
  };
  const afterClose = () => {
    if (!active) return;
    if (overlay) {
      if (!overlay.isCurrent()) return;
      const action = overlayAction.current;
      if (action.kind === "catalog") overlay.onCatalog();
      else if (action.kind === "related") onOpenFile?.(action.path);
      else overlay.onDismiss();
      return;
    }
    if (preferCatalog.current || !resolveOriginalFocus()) setFocusTile(path);
  };
  const openFromCatalog = (entry: { path: string; size: number; mtimeMs: number }, image: HTMLImageElement | null) => {
    if (entry.path === path) {
      origin.current = tile();
      treeOrigin.current = null;
      preferCatalog.current = false;
      setOriginal(false);
      setFocusTile(undefined);
      runSharedImageTransition({
        source: image,
        reduced,
        update: async () => {
          const arrived = awaitImageArrival(imageArrivalKey("detail", vaultId, path));
          setMode("detail");
          return arrived;
        },
      });
    } else if (onOpenFile) {
      runSharedImageTransition({
        source: image,
        reduced,
        update: async () => {
          const arrived = awaitImageArrival(imageArrivalKey("detail", vaultId, entry.path));
          onOpenFile(entry.path);
          return arrived;
        },
      });
    }
  };
  const retry = () => {
    setAttempt((n) => n + 1);
    setBroken(null);
    setDimensions(undefined);
    setOriginal(false);
  };
  const onFocused = useCallback(() => setFocusTile(undefined), []);

  return (
    <>
      {mode === "idle" && !overlay ? (
        <section className="hu-empty-state notes-unknown-file">
          <FileIcon name={name} size={36} />
          <h3>{name}</h3>
          <Button
            onClick={(event) => {
              origin.current = event.currentTarget;
              preferCatalog.current = false;
              setMode("detail");
            }}
          >
            {v.openImage}
          </Button>
        </section>
      ) : null}
      {catalogMounted ? (
        <div ref={catalog} className="notes-image-pane">
          <ImageCatalog
            dir={dir}
            currentPath={path}
            focusPath={mode === "catalog" ? focusTile : undefined}
            onFocused={onFocused}
            onOpen={openFromCatalog}
          />
        </div>
      ) : null}
      <Dialog
        open={active && mode === "detail"}
        title={name}
        ariaLabel={v.imageDetail(name)}
        testId="notes-image-viewer"
        initialFocusRef={surface}
        resolveReturnFocus={resolveViewerFocus}
        returnFocusScroll={
          overlay && documentScroll
            ? {
                owner: documentScroll.owner,
                target: documentScroll.origin,
                restoreFocus: overlay.restoreFocus,
                isCurrent: () =>
                  overlayAction.current.kind === "dismiss" &&
                  overlay.isCurrent() &&
                  sameDocumentScrollOrigin(documentScroll),
              }
            : undefined
        }
        onClose={() => showCatalog(false)}
        onClosed={afterClose}
        titleActions={
          <Button variant="ghost" aria-label={v.backToCatalog} onClick={() => showCatalog(true)}>
            {v.backToCatalog}
          </Button>
        }
        layout="media-viewer"
      >
        <div className="notes-image-viewer-grid">
          <div
            ref={surface}
            className="notes-image-viewer-surface"
            data-focus-ring="inset"
            data-testid="notes-image-surface"
            data-original={original ? "true" : undefined}
            role="region"
            aria-label={v.imageDetail(name)}
            tabIndex={0}
          >
            {src && !decodeFailed ? (
              <img
                src={src}
                alt={name}
                data-testid="file-image"
                data-image-cover=""
                data-image-path={path}
                style={
                  original && decodedDimensions
                    ? { inlineSize: decodedDimensions.width, blockSize: decodedDimensions.height }
                    : undefined
                }
                onLoad={({ currentTarget }) =>
                  setDimensions({
                    key: identity,
                    src,
                    width: currentTarget.naturalWidth,
                    height: currentTarget.naturalHeight,
                  })
                }
                onError={() => setBroken({ key: identity, src })}
              />
            ) : (
              <div
                className="notes-image-cover-empty"
                data-testid={error || decodeFailed ? "file-image-error" : undefined}
              >
                {error || decodeFailed ? (
                  <>
                    <p className="hu-field-error" role="alert">
                      {decodeFailed ? v.imageDecodeFailed : error || v.imageReadFailed}
                    </p>
                    <Button onClick={retry}>{v.retryImage}</Button>
                  </>
                ) : (
                  <p role="status" className="hu-hint-text">
                    {v.reading}
                  </p>
                )}
              </div>
            )}
          </div>
          <aside className="notes-image-viewer-aside" data-testid="notes-image-aside">
            <div className="notes-image-viewer-actions">
              <Button
                icon={ImageIcon}
                disabled={!src || decodeFailed}
                onClick={() => {
                  setOriginal(!original);
                  surface.current?.scrollTo?.({ top: 0, left: 0 });
                }}
              >
                {original ? v.fitViewer : v.viewOriginal}
              </Button>
            </div>
            <details
              data-testid="notes-image-info"
              open={!compact || infoExpanded}
              onToggle={(event) => {
                if (compact) setInfoExpanded(event.currentTarget.open);
              }}
            >
              <NativeDisclosureSummary>{v.fileInfo}</NativeDisclosureSummary>
              <ImageDetails
                path={path}
                name={name}
                dir={dir}
                size={size}
                mtimeMs={mtimeMs}
                dimensions={decodedDimensions}
                allowRelated={!overlay || (Boolean(src && !decodeFailed) && overlay.canRead())}
                onOpenFile={
                  onOpenFile
                    ? (target) => {
                        if (overlay) {
                          if (!overlay.onBeginClose()) return;
                          overlayAction.current = { kind: "related", path: target };
                          setMode("idle");
                        } else {
                          setMode("catalog");
                          onOpenFile(target);
                        }
                      }
                    : undefined
                }
              />
            </details>
          </aside>
        </div>
      </Dialog>
    </>
  );
}

function ImageDetails({
  path,
  name,
  dir,
  size,
  mtimeMs,
  dimensions,
  allowRelated = true,
  onOpenFile,
}: {
  path: string;
  name: string;
  dir: string;
  size: number;
  mtimeMs: number;
  dimensions: { width: number; height: number } | undefined;
  allowRelated?: boolean;
  onOpenFile: ((path: string) => void) | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const backlinks = useCapability<{ path: string; title: string }[]>(
    "notes.backlinks",
    { path },
    { enabled: allowRelated },
  );
  const links = allowRelated ? (backlinks.data ?? []) : [];
  const reference = links[0]?.path;
  const note = useCapability<{ text: string }>("notes.read", { path: reference }, { enabled: reference !== undefined });
  const summary =
    note.data &&
    splitDocument(note.data.text)
      .body.split(/\r?\n\r?\n/)
      .map((paragraph) => paragraph.trim())
      .find((paragraph) => /^[\p{L}\p{N}]/u.test(paragraph));
  const number = new Intl.NumberFormat("zh-CN");
  return (
    <>
      <div className="notes-image-crumb" data-with-description={summary ? "" : undefined}>
        <FolderOpen size={15} aria-hidden /> <span>知识库{dir ? ` / ${dir.split("/").join(" / ")}` : ""}</span>
      </div>
      {summary ? (
        <section>
          <h2>{v.imageDescription}</h2>
          <p>{summary}</p>
        </section>
      ) : null}
      <section>
        <dl className="notes-image-metadata">
          <dt>{v.fileName}</dt>
          <dd>{name}</dd>
          {dimensions?.width && dimensions.height ? (
            <>
              <dt>{v.dimensions}</dt>
              <dd>
                {number.format(dimensions.width)} × {number.format(dimensions.height)} px
              </dd>
            </>
          ) : null}
          <dt>{v.fileBytes}</dt>
          <dd>{humanSize(size)}</dd>
          <dt>{v.location}</dt>
          <dd>{path}</dd>
          <dt>{v.modified}</dt>
          <dd>{formatVaultInstant(mtimeMs, zone)}</dd>
        </dl>
      </section>
      {links.length > 0 ? (
        <section>
          <h2>{v.imageRelated}</h2>
          <ul className="notes-image-references">
            {links.map((link) => (
              <li key={link.path}>
                {onOpenFile ? (
                  <Button variant="ghost" onClick={() => onOpenFile(link.path)}>
                    {link.title}
                  </Button>
                ) : (
                  link.title
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="notes-image-file-actions">
        <ViewerPrimaryFileAction key={path} path={path} />
        <FileRevealVault />
      </div>
    </>
  );
}

/** 未知 / 超限 / 二进制：只有元信息与适用操作，不伪装成功渲染。 */
export function UnknownView({
  path,
  size,
  mtimeMs,
  reason,
  ext,
}: {
  path: string;
  size: number;
  mtimeMs: number;
  reason: UnknownReason;
  ext: string;
}) {
  const { zone } = useWorkbenchTimeZone();
  const inspector = useContext(FileInspector);
  const name = path.split("/").at(-1) ?? path;
  return (
    <section className="hu-empty-state notes-unknown-file" data-testid="file-unknown">
      <FileIcon name={name} size={36} />
      <h3>{name}</h3>
      <dl className="notes-property-grid">
        <dt>{v.type}</dt>
        <dd>{ext ? v.fileKind(ext) : v.noExt}</dd>
        <dt>{v.size}</dt>
        <dd data-testid="file-size">{humanSize(size)}</dd>
        <dt>{v.modified}</dt>
        <dd>{formatVaultInstant(mtimeMs, zone)}</dd>
        <dt>{v.location}</dt>
        <dd>{path}</dd>
      </dl>
      <p className="hu-hint-text">{reason === "too-large" ? v.metadataOnlyLarge(limitLabel(ext)) : v.metadataOnly}</p>
      <div className="notes-unknown-file-actions">
        <ViewerPrimaryFileAction key={path} path={path} />
        {inspector}
      </div>
    </section>
  );
}
