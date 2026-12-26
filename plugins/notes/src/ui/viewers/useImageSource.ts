import { useEngine } from "@huhu/workbench";
import { useLayoutEffect, useState, useMemo } from "react";
import { imageBlob, recallImage, rememberImage, forgetImage, useImageRevision } from "./image-handoff.js";

type ImageRead = { request: object } & ({ image: Blob } | { error: string });

export function useImageUrl(image: Blob | undefined) {
  const [current, setCurrent] = useState<{ image: Blob; url: string }>();
  useLayoutEffect(() => {
    if (!image) {
      setCurrent(undefined);
      return;
    }
    const url = URL.createObjectURL(image);
    setCurrent({ image, url });
    return () => URL.revokeObjectURL(url);
  }, [image]);
  return current && current.image === image ? current.url : undefined;
}

/**
 * 读取一张图。结果带着「Vault + 路径」的键，键不符（换了图、切了库、已卸载）的旧结果一律丢弃，不会串图。
 * 每次显示使用独立的 Blob 地址，图片替换、隐藏或卸载时释放。
 * 入口里刚读过的同一文件（路径、大小、修改时间都相同）可以先作为头图，让共享过渡有目标；读取结果仍以这次读取为准。
 */
export function useImageSource(
  path: string,
  ext: string,
  size: number,
  mtimeMs: number,
  enabled: boolean,
  attempt: number,
  isCurrent?: () => boolean,
) {
  const engine = useEngine();
  const { signal: boundary } = useImageRevision(engine, path);
  const request = useMemo(
    () => ({ engine, path, ext, size, mtimeMs, attempt, enabled, boundary, isCurrent }),
    [engine, path, ext, size, mtimeMs, attempt, enabled, boundary, isCurrent],
  );
  const [state, setState] = useState<ImageRead | null>(null);
  const [broken, setBroken] = useState<Blob>();
  useLayoutEffect(() => {
    setState(null);
    setBroken(undefined);
    if (!enabled || boundary.aborted || (isCurrent && !isCurrent())) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, boundary]);
    const initial = recallImage(engine, path, size, mtimeMs);
    const current = () => !signal.aborted && (!isCurrent || isCurrent());
    engine
      .call<{ base64: string }>("vault.readBinary", { path }, { signal })
      .then(({ base64 }) => {
        if (!current()) return;
        const image = imageBlob(ext, base64);
        rememberImage(engine, path, size, mtimeMs, image);
        setState({ request, image });
      })
      .catch((e: unknown) => {
        if (!current()) return;
        forgetImage(engine, path, size, mtimeMs, initial);
        setState({ request, error: e instanceof Error ? e.message : String(e) });
      });
    return () => controller.abort();
  }, [request, engine, path, size, mtimeMs, ext, enabled, isCurrent, boundary]);
  const current = state?.request === request ? state : null;
  const readable = enabled && !boundary.aborted && (!isCurrent || isCurrent());
  const image =
    readable && current && "image" in current
      ? current.image
      : readable && !current && !isCurrent && attempt === 0
        ? recallImage(engine, path, size, mtimeMs)
        : undefined;
  const decodeFailed = !!image && image === broken;
  const src = useImageUrl(decodeFailed ? undefined : image);
  function rejectImage() {
    forgetImage(engine, path, size, mtimeMs, image);
    setBroken(image);
  }
  return { src, error: current && "error" in current ? current.error : undefined, decodeFailed, rejectImage };
}
