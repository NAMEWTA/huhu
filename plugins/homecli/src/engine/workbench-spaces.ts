import { targetPath, type TargetPlatform } from "./target-machine.js";

export function terminalDirectory(os: TargetPlatform, cwd: string | undefined): string | null {
  if (!cwd || /\p{Cc}/u.test(cwd)) return null;
  const paths = targetPath(os);
  if (!paths.isAbsolute(cwd)) return null;
  const normalized = paths.normalize(cwd);
  const { root } = paths.parse(normalized);
  if (os === "win32" && root === "\\") return null;
  return normalized.length > root.length && normalized.endsWith(paths.sep) ? normalized.slice(0, -1) : normalized;
}

export function directoryKey(os: TargetPlatform, directory: string) {
  return os === "win32" ? directory.toLowerCase() : directory;
}

export function containsTerminalDirectory(os: TargetPlatform, root: string, cwd: string) {
  const paths = targetPath(os);
  const relative = paths.relative(root, cwd);
  return !paths.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${paths.sep}`);
}
