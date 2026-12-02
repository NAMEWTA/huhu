import { Button, CollapsibleHeader, Dialog, FileIcon, runSharedImageTransition, skipSharedImageTransition, useMotionPolicy } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { Image as ImageIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IMAGE_MIME, humanSize, limitLabel, type UnknownReason } from "./dispatch.js";
import { FileToolbar } from "./FileChrome.js";
import { ImageCatalog } from "./ImageCatalog.js";
import { announceImageArrival, awaitImageArrival, detailKey, recallImage, rememberImage, tileKey } from "./image-handoff.js";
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
export function ImageView({ path, ext, size, mtimeMs, onOpenFile }: { path: string; ext: string; size: number; mtimeMs: number; onOpenFile?: (path: string) => void }) {
  const { reduced } = useMotionPolicy();
  const name = path.split("/").at(-1) ?? path;
  const dir = parentOf(path);
  const { src, error, vaultId } = useImageSource(path, ext, size, mtimeMs);
  const [mode, setMode] = useState<"detail" | "catalog">("detail");
  const [catalogMounted, setCatalogMounted] = useState(false);
  const [focusTile, setFocusTile] = useState<string | undefined>();
  const [original, setOriginal] = useState(false);
  const detail = useRef<HTMLDivElement>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const originalTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (reduced) skipSharedImageTransition();
  }, [reduced]);

  const cover = () => detail.current?.querySelector<HTMLImageElement>("img[data-image-cover]") ?? null;
  const tile = () => [...(catalog.current?.querySelectorAll<HTMLButtonElement>("[data-image-tile]") ?? [])].find((item) => item.dataset.imagePath === path) ?? null;

  // 新界面提交后向等待者报到：被用户从入口点进来时顺手移交焦点。
  useLayoutEffect(() => {
    if (mode === "detail") {
      if (announceImageArrival(detailKey(vaultId, path), cover())) title.current?.focus();
    } else {
      const button = tile();
      if (announceImageArrival(tileKey(vaultId, path), button?.querySelector("img") ?? null)) button?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, path, vaultId, src]);

  const showCatalog = () => {
    setCatalogMounted(true);
    setFocusTile(path);
    runSharedImageTransition({
      source: cover(),
      reduced,
      update: async () => {
        const arrived = awaitImageArrival(tileKey(vaultId, path));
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
          const arrived = awaitImageArrival(detailKey(vaultId, path));
          setMode("detail");
          return arrived;
        },
      });
    } else if (onOpenFile) {
      runSharedImageTransition({
        source: image,
        reduced,
        update: async () => {
          const arrived = awaitImageArrival(detailKey(vaultId, entry.path));
          onOpenFile(entry.path);
          return arrived;
        },
      });
    }
  };

  const onFocused = useCallback(() => setFocusTile(undefined), []);

  return (
    <>
      <FileToolbar path={path} />
      <div ref={detail} className="notes-image-pane" hidden={mode !== "detail"}>
        <CollapsibleHeader
          ariaLabel={v.imageDetail(name)}
          backLabel={v.backToCatalog}
          onBack={showCatalog}
          titleRef={title}
          title={name}
          cover={
            src ? (
              <img src={src} alt={name} data-testid="file-image" data-image-cover="" data-image-path={path} />
            ) : (
              <div className="notes-image-cover-empty" data-testid={error ? "file-image-error" : undefined}>
                {error ? (
                  <p className="hu-field-error" role="alert">
                    {error || v.imageReadFailed}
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
            <Button ref={originalTrigger} icon={ImageIcon} disabled={!src} onClick={() => setOriginal(true)}>
              {v.viewOriginal}
            </Button>
          }
        >
          <section>
            <h2>{v.fileInfo}</h2>
            <dl className="notes-property-grid">
              <div>
                <dt>{v.fileName}</dt>
                <dd>{name}</dd>
              </div>
              <div>
                <dt>{v.size}</dt>
                <dd>{humanSize(size)}</dd>
              </div>
              <div>
                <dt>{v.modified}</dt>
                <dd>{new Date(mtimeMs).toLocaleString("zh-CN", { hour12: false })}</dd>
              </div>
              <div>
                <dt>{v.location}</dt>
                <dd>{path}</dd>
              </div>
            </dl>
          </section>
        </CollapsibleHeader>
      </div>
      {catalogMounted ? (
        <div ref={catalog} className="notes-image-pane" hidden={mode !== "catalog"}>
          <ImageCatalog dir={dir} currentPath={path} focusPath={mode === "catalog" ? focusTile : undefined} onFocused={onFocused} onOpen={openFromCatalog} />
        </div>
      ) : null}
      {original && src ? (
        <Dialog open title={name} onClose={() => setOriginal(false)} returnFocusRef={originalTrigger} wide>
          <img className="notes-image-original" src={src} alt={name} />
        </Dialog>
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
