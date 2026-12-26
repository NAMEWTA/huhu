const RECENTS_KEY = "huhu.palette.recents";
function invalidRecentId(id: string) {
  for (const ch of id) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f || ch === "/" || ch === "\\") return true;
  }
  return false;
}
function normalizeRecents(value: unknown) {
  if (!Array.isArray(value)) return [];
  const valid = new Set<string>();
  for (const id of value) {
    if (typeof id !== "string" || invalidRecentId(id)) continue;
    const parts = id.split(":");
    if (
      parts.length !== (parts[0] === "ext" ? 3 : 2) ||
      !["mod", "cmd", "ext"].includes(parts[0]!) ||
      parts.some((part) => !part.trim())
    )
      continue;
    valid.add(id);
    if (valid.size === 8) break;
  }
  return [...valid];
}
export const readRecents = () => {
  try {
    return normalizeRecents(JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]"));
  } catch {
    return [];
  }
};

export function rememberCommand(id: string, recents: readonly string[], setRecents: (next: string[]) => void) {
  if (!normalizeRecents([id]).length) return;
  const next = normalizeRecents([id, ...recents]);
  setRecents(next);
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    /* 隐私模式下不可用 */
  }
}
