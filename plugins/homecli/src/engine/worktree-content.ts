import { errors } from "@huhu/contracts";
import { targetRelative, type TargetMachine, type TargetPlatform } from "./target-machine.js";

// Git hashes the actual bytes without checkout filters. Each path is an argument.
const unix = [
  "total=0",
  "for file do",
  "  dir=${file%/*}",
  '  while [ "$dir" != "$file" ] && [ -n "$dir" ]; do',
  '    [ ! -L "$dir" ] || exit 8',
  "    next=${dir%/*}",
  '    [ "$next" != "$dir" ] || break',
  "    dir=$next",
  "  done",
  '  [ ! -L "$file" ] || exit 8',
  '  if [ ! -e "$file" ]; then printf "deleted\\n"; continue; fi',
  '  [ -f "$file" ] || exit 8',
  '  size=$(wc -c < "$file") || exit 8',
  "  total=$((total + size))",
  '  [ "$total" -le 67108864 ] || exit 8',
  '  hash=$(git hash-object --no-filters -- "$file") || exit 8',
  '  if [ -x "$file" ]; then mode=x; else mode=f; fi',
  '  printf "%s:%s\\n" "$mode" "$hash"',
  "done",
].join("\n");
const windows = `
$total=0
foreach ($file in $args) {
  $parent=Split-Path -Parent $file
  while ($parent) {
    $p=Get-Item -LiteralPath $parent -Force -ErrorAction SilentlyContinue
    if ($p -and ($p.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unsupported reparse point' }
    $parent=Split-Path -Parent $parent
  }
  $p=Get-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue
  if (!$p) { 'deleted'; continue }
  if ($p.PSIsContainer -or ($p.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unsupported file type' }
  $total += $p.Length
  if ($total -gt 67108864) { throw 'Changes exceed the preview limit' }
  $hash=git hash-object --no-filters -- $file
  if ($LASTEXITCODE -ne 0) { throw 'Unable to hash file' }
  "f:$hash"
}`;

export async function worktreeContent(target: TargetMachine, os: TargetPlatform, root: string, paths: string[]) {
  if (paths.length > 500) throw errors.invalidInput("待删除文件过多，无法确认全部影响");
  if (!paths.length) return [];
  const verified = paths.map(targetRelative);
  const content = await target.command(os, unix, windows, verified, root).catch((cause: unknown) => {
    if (cause instanceof Error && "code" in cause && cause.code === "INVALID_INPUT")
      throw errors.invalidInput("无法核对待删除内容。请检查链接、子模块或超过 64 MiB 的未提交文件");
    throw cause;
  });
  const fingerprints = content.split(/\r?\n/u).filter(Boolean);
  if (
    verified.length !== fingerprints.length ||
    fingerprints.some((item) => !/^(?:deleted|[fx]:[a-f0-9]{40}(?:[a-f0-9]{24})?)$/u.test(item))
  ) {
    throw errors.invalidInput("目标机未返回完整的待删除文件指纹");
  }
  return fingerprints;
}
