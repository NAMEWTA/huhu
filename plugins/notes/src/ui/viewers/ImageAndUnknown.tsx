import { Button, CollapsibleHeader, Dialog, FileIcon, announceImageArrival, awaitImageArrival, imageArrivalKey, isImageArrivalPending, runSharedImageTransition, skipSharedImageTransition, useMotionPolicy } from "@huhu/ui";
import { splitDocument } from "@huhu/vault/markdown";
import { host, useCapability, useEngine, type OpenOrigin } from "@huhu/workbench";
import { FolderOpen, Image as ImageIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IMAGE_MIME, humanSize, limitLabel, type UnknownReason } from "./dispatch.js";
import { FileOpenExternal, FileRevealVault, FileToolbar } from "./FileChrome.js";
import { ImageCatalog } from "./ImageCatalog.js";
import { recallImage, rememberImage } from "./image-handoff.js";
import { v } from "./strings.js";

type ImageRead = { key: string; src: string } | { key: string; error: string };

/**
 * 读取一张图。结果带着「Vault + 路径」的键，键不符（换了图、切了库、已卸载）的旧结果一律丢弃，不会串图。
 * 图以 data: 地址交给 <img>，没有 object URL，也就没有需要释放的句柄。
 * 入口里刚读过的同一文件（路径、大小、修改时间都相同）可以先作为头图，让共享过渡有目标；读取结果仍以这次读取为准。
 */
function useImageSource(path: string, ext: string, size: number, mtimeMs: number) {
  const engine = useEngine();
  const key = `${engine.vaultId}\u0000${path}`;
  const [state, setState] = useState<ImageRead | null>(null);
  useEffect(() => {
    let alive = true;
    engine
      .call<{ base64: string }>("vault.readBinary", { path })
      .then((r) => {
        if (!alive) return;
        const src = `data:${IMAGE_MIME[ext] ?? "application/octet-stream"};base64,${r.base64}`;
        rememberImage(engine.vaultId, path, size, mtimeMs, src);
        setState({ key, src });
      })
      .catch((e: unknown) => alive && setState({ key, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, [engine, path, ext, key, size, mtimeMs]);
  const current = state?.key === key ? state : null;
  const src = current ? ("src" in current ? current.src : undefined) : recallImage(engine.vaultId, path, size, mtimeMs);
  return { src, error: current && "error" in current ? current.error : undefined, vaultId: engine.vaultId };
}

const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/**
 * 图片（含 SVG：作为 <img> 显示，里面的脚本不会执行）。
 * 详情用折叠头图；返回到「同目录图片」目录，入口里的那张缩略图与头图之间是同一张图的共享过渡。
 */
export function ImageView({
  path,
  ext,
  size,
  mtimeMs,
  onOpenFile,
  origin,
  onLeaveOrigin,
  active = true,
}: {
  path: string;
  ext: string;
  size: number;
  mtimeMs: number;
  onOpenFile?: (path: string) => void;
  /** 这张图是从别的模块（例如收集记录）点进来的：返回按钮回到那里，而不是同目录图片目录。 */
  origin?: OpenOrigin | undefined;
  /** 已经按来源返回，来源不再有效。 */
  onLeaveOrigin?: () => void;
  active?: boolean;
}) {
  const { reduced } = useMotionPolicy();
  const name = path.split("/").at(-1) ?? path;
  const heading = name.replace(/\.[^.]+$/, "") || name;
  const dir = parentOf(path);
  const { src, error, vaultId } = useImageSource(path, ext, size, mtimeMs);
  const [mode, setMode] = useState<"detail" | "catalog">("detail");
  const [catalogMounted, setCatalogMounted] = useState(false);
  const [focusTile, setFocusTile] = useState<string | undefined>();
  const [original, setOriginal] = useState(false);
  const [dimensions, setDimensions] = useState<{ src: string; width: number; height: number }>();
  // 浏览器无法解码这张图（文件损坏或格式不受支持）：记下是哪张路径的哪份数据，换图或重新读到不同数据后自然失效。
  const [broken, setBroken] = useState<{ path: string; src: string } | null>(null);
  const decodeFailed = Boolean(src) && broken?.path === path && broken.src === src;
  const detail = useRef<HTMLDivElement>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const originalTrigger = useRef<HTMLButtonElement>(null);
  const from = origin?.vaultId === vaultId ? origin : undefined;

  useEffect(() => {
    if (reduced) skipSharedImageTransition();
  }, [reduced]);

  const cover = () => detail.current?.querySelector<HTMLImageElement>("img[data-image-cover]") ?? null;
  const tile = () => [...(catalog.current?.querySelectorAll<HTMLButtonElement>("[data-image-tile]") ?? [])].find((item) => item.dataset.imagePath === path) ?? null;

  // The file tree disappears in detail mode. Move focus without scrolling away from the cover.
  useLayoutEffect(() => {
    if (!active || mode !== "detail") return;
    // Blur the control the tree is about to hide before style recalculation drops its focus silently: the file tree
    // (shadow DOM) only gives up focus ownership on a real focusout, and would otherwise take focus back on return.
    let current = document.activeElement;
    while (current?.shadowRoot?.activeElement) current = current.shadowRoot.activeElement;
    if (current instanceof HTMLElement && current !== document.body && !detail.current?.contains(current)) current.blur();
    title.current?.focus({ preventScroll: true });
  }, [active, mode, path, vaultId]);

  // 新界面提交后向等待者报到：被用户从入口点进来时顺手移交焦点。
  useLayoutEffect(() => {
    if (mode === "detail") {
      const key = imageArrivalKey("detail", vaultId, path);
      // 头图还在读取：焦点先交出，等图出来（src 变化后本效果重跑）再报到，共享过渡才有真正的目标图。
      if (!cover() && !error && !decodeFailed && isImageArrivalPending(key)) title.current?.focus({ preventScroll: true });
      else if (announceImageArrival(key, cover())) title.current?.focus({ preventScroll: true });
    } else {
      const button = tile();
      if (announceImageArrival(imageArrivalKey("tile", vaultId, path), button?.querySelector("img") ?? null)) button?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, path, vaultId, src, error, decodeFailed]);

  const goBack = () => {
    if (!from) return showCatalog();
    // 来源界面由另一个模块提交：登记等它报到，把详情头图与来源里的同一张图接成一次过渡，再把焦点交还给那个位置。
    runSharedImageTransition({ source: cover(), reduced, update: () => from.restore() });
    onLeaveOrigin?.();
  };
  const showCatalog = () => {
    setCatalogMounted(true);
    setFocusTile(path);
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

  const openFromCatalog = (entry: { path: string; size: number; mtimeMs: number }, image: HTMLImageElement | null) => {
    if (entry.path === path) {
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

  const onFocused = useCallback(() => setFocusTile(undefined), []);

  return (
    <>
      <div ref={detail} className="notes-image-pane" data-notes-image-detail="" hidden={mode !== "detail"}>
        <CollapsibleHeader
          ariaLabel={v.imageDetail(name)}
          backLabel={from?.backLabel ?? v.backToCatalog}
          onBack={goBack}
          titleRef={title}
          title={heading}
          cover={
            src && !decodeFailed ? (
              <img
                src={src}
                alt={name}
                data-testid="file-image"
                data-image-cover=""
                data-image-path={path}
                onLoad={({ currentTarget }) => setDimensions({ src, width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
                onError={() => setBroken({ path, src })}
              />
            ) : (
              <div className="notes-image-cover-empty" data-testid={error || decodeFailed ? "file-image-error" : undefined}>
                {error || decodeFailed ? (
                  <p className="hu-field-error" role="alert">
                    {decodeFailed ? v.imageDecodeFailed : error || v.imageReadFailed}
                  </p>
                ) : (
                  <p className="hu-hint-text" role="status">
                    {v.reading}
                  </p>
                )}
              </div>
            )
          }
          actions={
            <Button ref={originalTrigger} icon={ImageIcon} variant="ghost" disabled={!src || decodeFailed} onClick={() => setOriginal(true)}>
              {v.viewOriginal}
            </Button>
          }
        >
          <ImageDetails path={path} name={name} dir={dir} size={size} mtimeMs={mtimeMs} dimensions={dimensions?.src === src && !decodeFailed ? dimensions : undefined} onOpenFile={onOpenFile} onOpenRecord={from ? goBack : undefined} />
        </CollapsibleHeader>
      </div>
      {catalogMounted ? (
        <div ref={catalog} className="notes-image-pane" hidden={mode !== "catalog"}>
          <ImageCatalog dir={dir} currentPath={path} focusPath={mode === "catalog" ? focusTile : undefined} onFocused={onFocused} onOpen={openFromCatalog} />
        </div>
      ) : null}
      {original && src && !decodeFailed ? (
        <Dialog open title={name} onClose={() => setOriginal(false)} returnFocusRef={originalTrigger} wide>
          <img className="notes-image-original" src={src} alt={name} onError={() => setBroken({ path, src })} />
        </Dialog>
      ) : null}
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
  onOpenFile,
  onOpenRecord,
}: {
  path: string;
  name: string;
  dir: string;
  size: number;
  mtimeMs: number;
  dimensions: { width: number; height: number } | undefined;
  onOpenFile: ((path: string) => void) | undefined;
  onOpenRecord: (() => void) | undefined;
}) {
  const backlinks = useCapability<{ path: string; title: string }[]>("notes.backlinks", { path });
  const links = backlinks.data ?? [];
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
        <h2>{v.fileInfo}</h2>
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
          <dd>{new Date(mtimeMs).toLocaleString("zh-CN", { hour12: false })}</dd>
        </dl>
      </section>
      {links.length > 0 || onOpenRecord ? (
        <section>
          <h2>{v.imageRelated}</h2>
          <ul className="notes-image-references">
            {onOpenRecord ? (
              <li>
                <Button variant="ghost" onClick={onOpenRecord}>
                  {v.backToRecord}
                </Button>
              </li>
            ) : null}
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
      {host()?.openVaultFile || host()?.revealVault ? (
        <div className="notes-image-file-actions">
          <FileOpenExternal key={path} path={path} />
          <FileRevealVault />
        </div>
      ) : null}
    </>
  );
}

/** 未知 / 超限 / 二进制：只有元信息与适用操作，不伪装成功渲染。 */
export function UnknownView({ path, size, mtimeMs, reason, ext }: { path: string; size: number; mtimeMs: number; reason: UnknownReason; ext: string }) {
  const name = path.split("/").at(-1) ?? path;
  return (
    <>
      <FileToolbar path={path} />
      <div className="hu-empty-state" style={{ margin: "auto" }} data-testid="file-unknown">
        <FileIcon name={name} size={36} />
        <h3>{name}</h3>
        <dl className="notes-property-grid" style={{ textAlign: "left" }}>
          <div>
            <dt>{v.type}</dt>
            <dd>{ext ? v.fileKind(ext) : v.noExt}</dd>
          </div>
          <div>
            <dt>{v.size}</dt>
            <dd data-testid="file-size">{humanSize(size)}</dd>
          </div>
          <div>
            <dt>{v.modified}</dt>
            <dd>{new Date(mtimeMs).toLocaleString("zh-CN", { hour12: false })}</dd>
          </div>
        </dl>
        <p className="hu-hint-text">{reason === "too-large" ? v.tooLarge(limitLabel(ext)) : v.noPreview}</p>
      </div>
    </>
  );
}
