import { useLayoutEffect, useMemo, useReducer } from "react";
import type { HuhuEvent } from "@huhu/contracts";
import { treeChange } from "../explorer/tree-events.js";
import { decodeBase64 } from "./binary.js";
import { IMAGE_MIME } from "./dispatch.js";
import type { EngineClient } from "@huhu/workbench";

/**
 * 图片目录与详情之间的小缓存：只在同一实际 EngineClient 内，
 * 按文件身份（Vault + 路径 + 大小 + 修改时间）记住最近读过的图。
 * 同一连接的详情头图可先显示缩略图的字节，随后仍重新读取并以结果为准。
 * 只保留有界的 Blob。每个界面自行申请、释放 URL，关闭目录不会撤销详情正在用的地址。
 * 换连接即使目录和元信息完全相同，也必须等待本连接的读取。
 */

const CACHE_LIMIT = 6;

// Only a number and the bytes survive the connection. The engine owns its
// observer and cannot be retained by the six-entry handoff.
const observed = new WeakSet<EngineClient>();
const blocked = new WeakMap<EngineClient, "disabled" | "closing">();
const recent = new Map<string, { scope: number; path: string; image: Blob }>();
const identity = (engine: EngineClient, path: string, size: number, mtimeMs: number) =>
  JSON.stringify([engine.connectionGeneration, engine.vaultId, path, size, mtimeMs]);

function changedPaths(event?: HuhuEvent) {
  if (!event) return [""];
  const payload = event.payload;
  if (event.type === "vault.fileChanged" && "change" in payload)
    return payload.change === "renamed" && !payload.from ? [""] : [payload.path, payload.from ?? payload.path];
  const delta = treeChange(event);
  if (delta && (delta.type === "access" || !delta.paths.length)) return [""];
  return delta?.paths;
}

function affected(paths: readonly string[], file: string, directory = false) {
  return paths.some(
    (path) =>
      !path ||
      file === path ||
      file.startsWith(path + "/") ||
      (directory && file === path.slice(0, Math.max(0, path.lastIndexOf("/")))),
  );
}

function observe(engine: EngineClient) {
  if (observed.has(engine)) return;
  observed.add(engine);
  const scope = engine.connectionGeneration;
  engine.onSessionObservation((event) => {
    if (event?.type === "engine.closing") blocked.set(engine, "closing");
    if (
      event?.type === "plugin.stateChanged" &&
      "id" in event.payload &&
      event.payload.id === "notes" &&
      "state" in event.payload &&
      blocked.get(engine) !== "closing"
    ) {
      if (event.payload.state === "active") blocked.delete(engine);
      else blocked.set(engine, "disabled");
    }
    const paths = changedPaths(event);
    if (!paths?.length) return;
    for (const [key, item] of recent) if (item.scope === scope && affected(paths, item.path)) recent.delete(key);
  });
}

export function useImageRevision(engine: EngineClient, path: string, directory = false) {
  const [revision, bump] = useReducer((n: number) => n + 1, 0);
  const boundary = useMemo(() => {
    const controller = new AbortController();
    if (blocked.has(engine)) controller.abort();
    return controller;
  }, [engine, path, directory, revision]);
  useLayoutEffect(() => {
    observe(engine);
    return engine.onSessionObservation((event) => {
      const paths = changedPaths(event);
      if (!paths || !affected(paths, path, directory)) return;
      // A response may settle before React renders the replacement request.
      boundary.abort();
      bump();
    });
  }, [engine, path, directory, boundary]);
  return { revision, signal: boundary.signal };
}

export function rememberImage(engine: EngineClient, path: string, size: number, mtimeMs: number, image: Blob) {
  observe(engine);
  const key = identity(engine, path, size, mtimeMs);
  recent.delete(key);
  recent.set(key, { scope: engine.connectionGeneration, path, image });
  while (recent.size > CACHE_LIMIT) recent.delete(recent.keys().next().value!);
}
export function recallImage(engine: EngineClient, path: string, size: number, mtimeMs: number) {
  return recent.get(identity(engine, path, size, mtimeMs))?.image;
}
export function forgetImage(
  engine: EngineClient,
  path: string,
  size: number,
  mtimeMs: number,
  image: Blob | undefined,
) {
  const key = identity(engine, path, size, mtimeMs);
  if (image && recent.get(key)?.image === image) recent.delete(key);
}

export function imageBlob(ext: string, base64: string): Blob {
  const type = IMAGE_MIME[ext];
  if (!type) throw new Error("不支持的图片类型");
  return new Blob([decodeBase64(base64)], { type });
}
