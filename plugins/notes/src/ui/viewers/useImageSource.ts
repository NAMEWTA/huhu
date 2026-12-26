import { useEngine } from "@huhu/workbench";
import { useEffect, useState } from "react";
import { IMAGE_MIME } from "./dispatch.js";
import { recallImage, rememberImage } from "./image-handoff.js";

type ImageRead = { key: string; src: string } | { key: string; error: string };

/**
 * 读取一张图。结果带着「Vault + 路径」的键，键不符（换了图、切了库、已卸载）的旧结果一律丢弃，不会串图。
 * 图以 data: 地址交给 <img>，没有 object URL，也就没有需要释放的句柄。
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
        rememberImage(engine, path, size, mtimeMs, src);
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
      ? recallImage(engine, path, size, mtimeMs)
      : undefined;
  return { src, error: current && "error" in current ? current.error : undefined };
}
