import { archiveSegments } from "@huhu/contracts";
import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

/** 受保护目录：任何路径段（含符号链接解析后）命中都拒绝，大小写不敏感（macOS / Windows 文件系统不分大小写）。 */
const PROTECTED_SEGMENTS: ReadonlySet<string> = new Set([".huhu", ".git", ".agents", "node_modules"]);
export const MAX_PREVIEW_FILE_BYTES = 64 * 1024 * 1024;
export const MAX_PREVIEW_RESOURCES = 64;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".txt": "text/plain; charset=utf-8",
};

export const mimeFor = (file: string): string => MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";

/** Build the preview CSP for a transport's resource source and the admitted workbench ancestor. */
export function previewCsp({
  resourceSource,
  frameAncestors,
  sandbox = false,
}: {
  resourceSource: string;
  frameAncestors: string;
  sandbox?: boolean;
}): string {
  return [
    ...(sandbox ? ["sandbox allow-scripts", "worker-src 'none'"] : []),
    "default-src 'none'",
    `img-src ${resourceSource} data:`,
    `style-src ${resourceSource} 'unsafe-inline'`,
    `script-src ${resourceSource} 'unsafe-inline'`,
    `font-src ${resourceSource}${sandbox ? "" : " data:"}`,
    `media-src ${resourceSource}`,
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-src 'none'",
    `frame-ancestors ${frameAncestors}`,
  ].join("; ");
}

export type PreviewResolution =
  | { ok: true; abs: string; rel: string; requested: string }
  | { ok: false; status: 400 | 403 | 404; reason: string };

const hasProtectedSegment = (segments: readonly string[]): boolean =>
  (archiveSegments(segments.join("/"))?.length ?? 0) < 3 &&
  segments.some((s) => PROTECTED_SEGMENTS.has(s.toLowerCase()));

/** 把 URL 路径解析为 Vault 内的真实文件；越界 / 符号链接逃逸 / 受保护目录 / 非文件都拒绝。 */
export function resolvePreviewPath(vaultRoot: string, urlPathname: string): PreviewResolution {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return { ok: false, status: 400, reason: "路径编码无效" };
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return { ok: false, status: 400, reason: "路径含非法字符" };
  const segments = decoded.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) return { ok: false, status: 404, reason: "没有指定文件" };
  if (segments.some((s) => s === ".." || s === ".")) return { ok: false, status: 403, reason: "路径越界" };
  if (hasProtectedSegment(segments)) return { ok: false, status: 403, reason: "受保护目录" };
  let root: string;
  try {
    root = realpathSync(vaultRoot);
  } catch {
    return { ok: false, status: 404, reason: "Vault 不可用" };
  }
  const candidate = path.join(root, ...segments);
  if (!existsSync(candidate)) return { ok: false, status: 404, reason: "文件不存在" };
  let real: string;
  try {
    real = realpathSync(candidate);
  } catch {
    return { ok: false, status: 404, reason: "文件不存在" };
  }
  const rel = path.relative(root, real);
  if (rel.startsWith("..") || path.isAbsolute(rel))
    return { ok: false, status: 403, reason: "符号链接指向 Vault 之外" };
  if (
    hasProtectedSegment(rel.split(path.sep)) ||
    (archiveSegments(rel.split(path.sep).join("/")) && real !== candidate)
  )
    return { ok: false, status: 403, reason: "符号链接指向受保护目录" };
  let st;
  try {
    st = statSync(real);
  } catch {
    return { ok: false, status: 404, reason: "文件不存在" };
  }
  if (!st.isFile()) return { ok: false, status: 404, reason: "不是文件" };
  if (st.size > MAX_PREVIEW_FILE_BYTES) return { ok: false, status: 403, reason: "文件过大" };
  return { ok: true, abs: real, rel: rel.split(path.sep).join("/"), requested: segments.join("/") };
}
