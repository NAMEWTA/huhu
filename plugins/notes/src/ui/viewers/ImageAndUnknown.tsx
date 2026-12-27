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
import { useWorkbenchTimeZone, useEngine } from "@huhu/workbench";
import { Image as ImageIcon } from "lucide-react";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { humanSize, limitLabel, type UnknownReason } from "./dispatch.js";
import { FileInspector, ViewerPrimaryFileAction } from "./FileChrome.js";
import { ImageCatalog } from "./ImageCatalog.js";
import { v } from "./strings.js";
import { ImageDetails } from "./ImageDetails.js";
import { useImageSource } from "./useImageSource.js";
import {
  NARROW_IMAGE_QUERY,
  availableOrigin,
  type TreeImageOrigin,
  type ImageOpenIntent,
  documentScrollOrigin,
  sameDocumentScrollOrigin,
  captureTreeImageOrigin,
  findTreeImageOrigin,
} from "./image-origin.js";

import "./viewers.css";

/** Direct native image viewer. The directory remains the ordinary return route; zoom is never a second modal. */
export function ImageView({
  path,
  ext,
  size,
  mtimeMs,
  onOpenFile,
  openIntent,
  freshRead = false,
  overlay,
  active = true,
}: {
  path: string;
  ext: string;
  size: number;
  mtimeMs: number;
  onOpenFile?: (path: string) => void;
  openIntent?: ImageOpenIntent | null | undefined;
  freshRead?: boolean;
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
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  const [mode, setMode] = useState<"idle" | "detail" | "catalog">(openIntent === undefined ? "detail" : "idle");
  // A file can shrink back to the exact size and timestamp of an older thumbnail.
  const [attempt, setAttempt] = useState(freshRead ? 1 : 0);
  const [catalogMounted, setCatalogMounted] = useState(false);
  const [focusTile, setFocusTile] = useState<string | undefined>();
  const [original, setOriginal] = useState(false);
  const [compact, setCompact] = useState(
    () => typeof matchMedia !== "undefined" && matchMedia(NARROW_IMAGE_QUERY).matches,
  );
  const [infoExpanded, setInfoExpanded] = useState(!compact);
  const engine = useEngine();
  const vaultId = engine.vaultId;
  const { src, error, decodeFailed, rejectImage } = useImageSource(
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
      if (!openIntent.consume()) {
        // An explicit retry can open the image again after its original tree intent was consumed.
        if (freshRead && !earlier) setMode("detail");
        return;
      }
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
  }, [active, openIntent, vaultId, path, mode, freshRead]);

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
    surface.current?.focus({ preventScroll: true });
    setAttempt((n) => n + 1);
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
      {catalogMounted && active ? (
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
                onError={rejectImage}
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

/** 未知 / 超限 / 二进制：只有元信息与适用操作，不伪装成功渲染。 */
export function UnknownView({
  path,
  size,
  mtimeMs,
  reason,
  ext,
  onRetryImage,
}: {
  path: string;
  size: number;
  mtimeMs: number;
  reason: UnknownReason;
  ext: string;
  onRetryImage?: (() => void) | undefined;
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
        {onRetryImage && <Button onClick={onRetryImage}>{v.retryImage}</Button>}
        <ViewerPrimaryFileAction key={path} path={path} />
        {inspector}
      </div>
    </section>
  );
}
