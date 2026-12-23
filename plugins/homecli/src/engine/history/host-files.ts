import { fstatSync, readSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import type { HerdrCore } from "@huhu/herdr-client";
import type { WorkbenchHistoryRow, WorkbenchHistoryTarget } from "../../shared/native-history.js";
import { agyTranscriptPaths, isFullAgyTranscript, parseAgyIndex } from "./agy-history.js";
import { launchHash } from "../launch-binding.js";
import { verifyGitCheckout, verifyLocalCheckout } from "../project-worktrees.js";
import type { SpaceStore } from "../spaces.js";
import {
  assertInside,
  selectTargetMachine,
  TargetMachine,
  targetPath,
  type TargetPlatform,
} from "../target-machine.js";
import type { HistoryFile, HistoryFiles } from "./evidence-window.js";
import {
  isValidNativeId,
  nativeHistoryHeader,
  nativeHistoryProfile,
  readSelectedHistory,
  type HistoryProjection,
} from "./scanner.js";

const listLimit = 96;
const blockSize = 4096;
const firstBytes = 128 * 1024;
const recordPath = /^[^\p{Cc}]+\.jsonl$/u;

function identity(value: WorkbenchHistoryTarget): WorkbenchHistoryTarget {
  return {
    machineId: value.machineId,
    spaceId: value.spaceId,
    spaceRevision: value.spaceRevision,
    provider: value.provider,
    ...(value.checkoutRoot && { checkoutRoot: value.checkoutRoot }),
  };
}

async function remoteCatalog(
  target: TargetMachine,
  platform: TargetPlatform,
  provider: WorkbenchHistoryTarget["provider"],
  cwd: string,
  nativeId?: string,
) {
  const wanted = provider === "agy" ? "transcript*.jsonl" : nativeId ? `*${nativeId}*.jsonl` : "*.jsonl";
  const unix = `
case "$1" in
  codex) profile=\${CODEX_HOME:-"$HOME/.codex"}; set -- "$2" "$profile" sessions archived_sessions ;;
  claude) profile=\${CLAUDE_CONFIG_DIR:-"$HOME/.claude"}; set -- "$2" "$profile" projects ;;
  agy) profile=\${ANTIGRAVITY_CLI_HOME:-"$HOME/.gemini/antigravity-cli"}; set -- "$2" "$profile" brain ;;
  pi) profile=\${PI_CODING_AGENT_SESSION_DIR:-\${PI_CODING_AGENT_DIR:-"$HOME/.pi/agent"}/sessions}; set -- "$2" "$profile" . ;;
esac
profile=$(CDPATH= cd -P -- "$2" 2>/dev/null && pwd -P) || exit 0
pattern=$1; shift 2
printf '%s\\n' "$profile"
for store in "$@"; do
  candidate="$profile/$store"
  [ -d "$candidate" ] && [ ! -L "$candidate" ] || continue
  find "$candidate" -maxdepth 6 -type f -name "$pattern" -print
 done | head -n ${listLimit + 1}`;
  const windows = `
$provider=$args[0]; $pattern=$args[1]
switch ($provider) {
 'codex' {$profile=$env:CODEX_HOME; if(!$profile){$profile=Join-Path $HOME '.codex'}; $stores=@('sessions','archived_sessions')}
 'claude' {$profile=$env:CLAUDE_CONFIG_DIR; if(!$profile){$profile=Join-Path $HOME '.claude'}; $stores=@('projects')}
 'agy' {$profile=$env:ANTIGRAVITY_CLI_HOME; if(!$profile){$profile=Join-Path $HOME '.gemini/antigravity-cli'}; $stores=@('brain')}
 'pi' {$profile=$env:PI_CODING_AGENT_SESSION_DIR; if(!$profile){$agent=$env:PI_CODING_AGENT_DIR; if(!$agent){$agent=Join-Path $HOME '.pi/agent'}; $profile=Join-Path $agent 'sessions'}; $stores=@('.')}
}
if(!(Test-Path -LiteralPath $profile -PathType Container)){return}
$profile=(Get-Item -LiteralPath $profile).FullName; $profile
& { foreach($store in $stores){ $dir=Join-Path $profile $store; if(Test-Path -LiteralPath $dir -PathType Container){ Get-ChildItem -LiteralPath $dir -Recurse -Depth 6 -File -Filter $pattern | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } | ForEach-Object FullName } } } | Select-Object -First ${listLimit + 1}`;
  const [profile, ...files] = (await target.command(platform, unix, windows, [provider, wanted], cwd))
    .trimEnd()
    .split(/\r?\n/u);
  if (!profile || !targetPath(platform).isAbsolute(profile)) return undefined;
  return {
    profile,
    files: files.slice(0, listLimit).filter((file) => recordPath.test(file) && targetPath(platform).isAbsolute(file)),
    limited: files.length > listLimit,
  };
}

async function remoteRange(
  target: TargetMachine,
  platform: TargetPlatform,
  cwd: string,
  file: string,
  offset: number,
  length: number,
) {
  const skip = Math.floor(offset / blockSize);
  const start = offset % blockSize;
  const count = length ? Math.ceil((length + start) / blockSize) : 0;
  const unix = `set -e
file=$1
[ ! -L "$file" ] && [ -f "$file" ] || exit 4
stamp() { ${platform === "darwin" ? 'stat -f "%d:%i:%z:%m:%c:%B" "$file"' : 'stat -c "%d:%i:%s:%Y:%Z:%W:%y:%z" -- "$file"'}; }
before=$(stamp)
printf '%s\\n' "$before"
if [ "$3" != 0 ]; then dd if="$file" bs=${blockSize} skip="$2" count="$3" 2>/dev/null | base64; fi
[ "$before" = "$(stamp)" ]`;
  const windows = `
$location=$args[0]; $offset=[long]$args[3]; $length=[int]$args[4]
function Stamp { $f=Get-Item -LiteralPath $location; if($f.PSIsContainer -or ($f.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Not a regular file'}; "0:$($f.CreationTimeUtc.Ticks):$($f.Length):$([DateTimeOffset]::new($f.LastWriteTimeUtc).ToUnixTimeSeconds()):$($f.LastWriteTimeUtc.Ticks)" }
$before=Stamp; $before
if($length -gt 0){ $f=[IO.File]::Open($location,'Open','Read','ReadWrite'); try { [void]$f.Seek($offset,'Begin'); $buffer=New-Object byte[] $length; $got=0; while($got -lt $length){$n=$f.Read($buffer,$got,$length-$got); if($n -eq 0){break}; $got+=$n}; [Convert]::ToBase64String($buffer,0,$got) } finally {$f.Dispose()} }
if($before -ne (Stamp)){throw 'Source changed'}`;
  const raw = await target.command(
    platform,
    unix,
    windows,
    [file, String(skip), String(count), String(offset), String(length)],
    cwd,
  );
  const [stamp = "", ...encoded] = raw.trimEnd().split(/\r?\n/u);
  const [device, inode, bytes, seconds, , birth] = stamp.split(":");
  const size = Number(bytes);
  const timestamp = Number(seconds) * 1000;
  if (!device || !inode || !Number.isSafeInteger(size) || size < 0 || !Number.isFinite(timestamp)) return undefined;
  const data = Buffer.from(encoded.join(""), "base64");
  return {
    physical: `${device}:${inode}:${birth ?? ""}`,
    stamp,
    size,
    updatedAt: new Date(timestamp).toISOString(),
    data: platform === "win32" ? data : data.subarray(start, start + length),
  };
}

export function historyFiles(options: {
  core: HerdrCore;
  spaces: SpaceStore;
  projection: HistoryProjection;
  vaultId: string;
  env: () => NodeJS.ProcessEnv;
  home?: string;
}): HistoryFiles {
  const { core, spaces, projection, vaultId } = options;
  return async (selection, signal, source) => {
    const target = identity(selection);
    if (source && source.vaultId !== vaultId) return { files: [], limited: false };
    const { machineId, provider, spaceId, spaceRevision } = target;
    if (machineId === spaces.machineId) {
      const space = spaces.validateForLaunch(spaceId, spaceRevision);
      const env = options.env();
      const home = options.home ?? os.homedir();
      const client = await core.peek(signal);
      const coreId =
        client && client !== "absent"
          ? (await client.call<{ core: { id: string } }>("hello", {}, signal)).core.id
          : null;
      if (source && source.coreId !== coreId) return { files: [], limited: false };
      const profile =
        provider === "pi"
          ? (env["PI_CODING_AGENT_SESSION_DIR"] ??
            path.join(env["PI_CODING_AGENT_DIR"] ?? path.join(home, ".pi", "agent"), "sessions"))
          : nativeHistoryProfile(provider, env, home);
      if (!profile) return { files: [], limited: false };
      const profileId = launchHash([machineId, provider, profile]);
      const root = target.checkoutRoot
        ? (await verifyLocalCheckout(space.root, target.checkoutRoot, signal)).root
        : space.root;
      const scanOptions = { roots: [root], providers: [provider], env, home };
      const listing = await projection.scan(scanOptions, { fresh: Boolean(source) });
      const entries = source
        ? listing.entries.filter((entry) => entry.nativeSessionId === source.nativeSessionId)
        : listing.entries;
      const files: HistoryFile[] = [];
      for (const entry of entries.slice(0, listLimit)) {
        const row: WorkbenchHistoryRow = {
          ...target,
          vaultId,
          coreId,
          profileId,
          nativeSessionId: entry.nativeSessionId,
          sourceId: launchHash([vaultId, machineId, coreId, profileId, entry.historyId]),
          sourceRevision: entry.revision,
          title: entry.title,
          updatedAt: entry.updatedAt,
          cwd: entry.cwd,
          ...(entry.partial && { partial: true }),
        };
        const size = entry.partial
          ? 0
          : readSelectedHistory(
              provider,
              entry.file,
              entry.nativeSessionId,
              entry.historyId,
              (fd) => fstatSync(fd).size,
              entry.revision,
              entry.cwd,
            );
        if (size === undefined) continue;
        files.push({
          row,
          file: entry.file,
          profile,
          size,
          read: async (offset, length) =>
            readSelectedHistory(
              provider,
              entry.file,
              entry.nativeSessionId,
              entry.historyId,
              (fd) => {
                const buffer = Buffer.alloc(length);
                return buffer.subarray(0, readSync(fd, buffer, 0, length, offset));
              },
              entry.revision,
              entry.cwd,
            ),
        });
      }
      return { files, limited: entries.length > listLimit };
    }
    const space = spaces.remote(spaceId, spaceRevision);
    if (space.machineId !== machineId) throw errors.invalidInput("历史来源与目标工作区不匹配");
    const selected = await selectTargetMachine(core, machineId, signal);
    if (selected.coreId !== space.coreId || (source && source.coreId !== space.coreId))
      return { files: [], limited: false };
    const host = new TargetMachine(selected, signal);
    if ((await host.directory(space.os, space.root)) !== space.root)
      throw errors.versionConflict(String(space.revision));
    const paths = targetPath(space.os);
    const checkout = target.checkoutRoot
      ? await verifyGitCheckout(
          (directory, args) =>
            host.run(["git", "--no-optional-locks", "-c", "core.fsmonitor=false", ...args], directory),
          space.root,
          target.checkoutRoot,
          paths,
          undefined,
          signal,
        )
      : undefined;
    const root = checkout?.root ?? space.root;
    if (checkout && paths.relative(root, await host.directory(space.os, root)))
      throw errors.versionConflict(String(space.revision));
    spaces.remote(spaceId, spaceRevision);
    const catalog = await remoteCatalog(
      host,
      space.os,
      provider,
      root,
      source && provider !== "pi" && isValidNativeId(source.nativeSessionId) ? source.nativeSessionId : undefined,
    );
    if (!catalog) return { files: [], limited: false };
    const { profile } = catalog;
    const profileId = launchHash([machineId, provider, profile]);
    if (source && source.profileId !== profileId) return { files: [], limited: false };
    const files: HistoryFile[] = [];
    const indexPath = paths.join(profile, "history.jsonl");
    const index =
      provider === "agy"
        ? await remoteRange(host, space.os, space.root, indexPath, 0, firstBytes).catch(() => undefined)
        : undefined;
    const tail =
      index && index.size > firstBytes
        ? await remoteRange(host, space.os, space.root, indexPath, index.size - firstBytes, firstBytes).catch(
            () => undefined,
          )
        : index;
    const agy = parseAgyIndex(tail?.stamp === index?.stamp && tail ? tail.data : Buffer.alloc(0), paths);
    const specific =
      provider === "agy" && source && isValidNativeId(source.nativeSessionId)
        ? agyTranscriptPaths(profile, source.nativeSessionId, paths)
        : [];
    const catalogFiles =
      provider === "agy"
        ? [...catalog.files].sort(
            (a, b) => Number(isFullAgyTranscript(b, paths)) - Number(isFullAgyTranscript(a, paths)),
          )
        : catalog.files;
    const candidates = [...new Set([...specific, ...catalogFiles])];
    const foundAgyIds = new Set<string>();
    for (const file of candidates) {
      signal?.throwIfAborted();
      try {
        const style = targetPath(space.os);
        const parent = await host.directory(space.os, style.dirname(file));
        assertInside(space.os, profile, parent);
        const canonical = style.join(parent, style.basename(file));
        const range = await remoteRange(host, space.os, space.root, canonical, 0, firstBytes);
        if (!range) continue;
        const metadata = nativeHistoryHeader(provider, range.data);
        let agyId: string | undefined;
        let agyPartial = false;
        if (provider === "agy") {
          const [brain, id] = style.relative(profile, canonical).split(style.sep);
          if (brain !== "brain" || !id || !agyTranscriptPaths(profile, id, style).includes(canonical)) continue;
          if (foundAgyIds.has(id)) continue;
          if (metadata.id && metadata.id !== id) continue;
          agyId = id;
          agyPartial = !isFullAgyTranscript(canonical, style);
        }
        const nativeSessionId =
          agyId ?? metadata.id ?? (provider === "claude" ? style.basename(canonical, ".jsonl") : null);
        const summary = agyId ? agy.get(agyId) : undefined;
        const rawCwd = summary?.directories[0] ?? metadata.cwd;
        if (!nativeSessionId || !isValidNativeId(nativeSessionId) || !rawCwd || !style.isAbsolute(rawCwd)) continue;
        if (source && source.nativeSessionId !== nativeSessionId) continue;
        const cwd = await host.directory(space.os, rawCwd);
        assertInside(space.os, root, cwd);
        const sourceId = launchHash([
          vaultId,
          machineId,
          space.coreId,
          profileId,
          nativeSessionId,
          canonical,
          cwd,
          range.physical,
        ]);
        const sourceRevision = launchHash([sourceId, range.stamp, launchHash(range.data.toString("base64"))]);
        const row: WorkbenchHistoryRow = {
          ...target,
          vaultId,
          coreId: space.coreId,
          profileId,
          nativeSessionId,
          sourceId,
          sourceRevision,
          title: summary?.title ?? metadata.title ?? "（无标题）",
          updatedAt: summary?.at ?? range.updatedAt,
          cwd,
          ...(agyPartial && { partial: true }),
        };
        if (agyId) foundAgyIds.add(agyId);
        files.push({
          row,
          file: canonical,
          profile,
          size: range.size,
          read: async (offset, length) => {
            const next = await remoteRange(host, space.os, space.root, canonical, offset, length).catch(
              () => undefined,
            );
            signal?.throwIfAborted();
            return next?.stamp === range.stamp ? next.data : undefined;
          },
        });
      } catch {
        signal?.throwIfAborted();
      }
    }
    if (index && tail && index.stamp === tail.stamp) {
      for (const summary of [...agy.values()].slice(0, listLimit)) {
        if (foundAgyIds.has(summary.id) || (source && summary.id !== source.nativeSessionId) || !summary.directories[0])
          continue;
        try {
          const cwd = await host.directory(space.os, summary.directories[0]);
          assertInside(space.os, root, cwd);
          const sourceId = launchHash([
            vaultId,
            machineId,
            space.coreId,
            profileId,
            summary.id,
            indexPath,
            cwd,
            index.physical,
          ]);
          const row: WorkbenchHistoryRow = {
            ...target,
            vaultId,
            coreId: space.coreId,
            profileId,
            nativeSessionId: summary.id,
            sourceId,
            sourceRevision: launchHash([sourceId, summary]),
            title: summary.title ?? "（无标题）",
            updatedAt: summary.at ?? index.updatedAt,
            cwd,
            partial: true,
          };
          files.push({ row, file: indexPath, profile, size: 0, read: async () => undefined });
        } catch {
          signal?.throwIfAborted();
        }
      }
    }
    files.sort(
      (a, b) => b.row.updatedAt.localeCompare(a.row.updatedAt) || a.row.sourceId.localeCompare(b.row.sourceId),
    );
    return { files: files.slice(0, listLimit), limited: catalog.limited || files.length > listLimit };
  };
}
