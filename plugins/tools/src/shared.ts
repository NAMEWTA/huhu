export const MAX_FILE = 100 * 1024 * 1024;
// A base64-encoded block must fit inside the workbench's 8 MiB JSON request.
export const BLOCK_SIZE = 3 * 1024 * 1024;
export const apiKeyPattern = /^[!-~]{1,512}$/;
export const formats = [
  ".pdf",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".bmp",
  ".tif",
  ".tiff",
];
export const purposes = ["text_recognition", "rich_layout_recognition"] as const;
export type Purpose = (typeof purposes)[number];

export function fileProblem(name: string, size: number) {
  if (name.length > 255 || /[\p{Cc}/\\]/u.test(name) || !formats.some((suffix) => name.toLowerCase().endsWith(suffix)))
    return "请选择 PDF、Word、PowerPoint 或支持的图片，文件名不超过 255 个字符。";
  if (size <= 0) return "文件为空，请重新选择。";
  if (size > MAX_FILE) return "文件超过 100 MiB，请拆分后再选择。";
}

export function validQuery(query: string) {
  return query.trim().length > 0 && [...query].length <= 10_000;
}

export function website(raw: string): URL | undefined {
  try {
    const url = new URL(raw);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url;
  } catch {
    // Unusable links are displayed as text only.
  }
}
