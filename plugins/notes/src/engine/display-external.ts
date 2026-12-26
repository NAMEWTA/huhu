import { lstatSync } from "node:fs";
import { errors } from "@huhu/contracts";
import { type CapabilityContext } from "@huhu/kernel";
import { normalizeRelPath, protectedKindOf, resolveReadableAsset, type VaultFiles } from "@huhu/vault";
import { parseDisplayLiteral, type DisplayLiteralEntry } from "../shared/display-literals.js";

/** Use only real transport authority and the existing ordinary-file boundary. Never expand an expression. */
export function authorizedDisplayEntry(c: CapabilityContext, files: VaultFiles, rel: string): DisplayLiteralEntry {
  c.signal.throwIfAborted();
  c.assertCapabilityCurrent?.();
  if (normalizeRelPath(rel) !== rel || protectedKindOf(rel)) throw errors.permissionDenied("文件显示规则");
  const guard = c.currentKnowledge?.() ?? c.knowledge;
  if (!guard || !guard.allowPath(rel, "recall")) throw errors.permissionDenied("文件显示规则");
  resolveReadableAsset(files.root, rel);
  const info = lstatSync(files.abs(rel), { throwIfNoEntry: false });
  if (!info) throw errors.notFound("文件显示规则");
  const kind = info.isDirectory() ? "dir" : info.isSymbolicLink() ? "symlink" : info.isFile() ? "file" : null;
  if (!kind || (kind === "dir" && !guard.allowPath(rel, "recall", true))) throw errors.permissionDenied("文件显示规则");
  return { path: rel, kind };
}

export function visibleDisplayEntries(c: CapabilityContext, files: VaultFiles, text: string): DisplayLiteralEntry[] {
  const out = new Map<string, DisplayLiteralEntry>();
  for (const [i, line] of text.split("\n").entries()) {
    const item = parseDisplayLiteral(line, i === 0);
    if (!item || item.negative || out.has(item.path)) continue;
    try {
      const entry = authorizedDisplayEntry(c, files, item.path);
      if (!item.directory || entry.kind === "dir") out.set(item.path, entry);
    } catch (error) {
      c.signal.throwIfAborted();
      c.assertCapabilityCurrent?.();
      // Only object-specific denials/missing/invalid coordinates are omitted.
      // Infrastructure failures must not become an editable empty state.
      const code = (error as { code?: unknown })?.code;
      if (
        !["PERMISSION_DENIED", "NOT_FOUND", "PATH_OUTSIDE_VAULT", "INVALID_INPUT", "ENOENT", "ENOTDIR"].includes(
          String(code),
        )
      )
        throw error;
    }
  }
  c.signal.throwIfAborted();
  c.assertCapabilityCurrent?.();
  return [...out.values()];
}
