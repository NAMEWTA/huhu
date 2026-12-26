import { errors } from "@huhu/contracts";
import { MCP_PORTABLE_SYNC_PATH } from "../shared/sync-scope.js";
import { ScopeReceivePreview } from "../shared/sync-scope-receive.js";
import { ledgerKind, portableDeclaration } from "./sync-scope-paths.js";
import {
  readScopeTip,
  validateScopeSnapshot,
  withPrivateScopeRepository,
  type ScopeSnapshotManifest,
  type ScopeInvocation,
} from "./sync-scope-snapshot.js";

type Entry = ScopeSnapshotManifest["entries"][number];
export const indexPath = ".huhu/ledger/books.json";

export function bookMember(file: string, bookId: string) {
  return file === indexPath || (ledgerKind(file) !== null && file.split("/")[3] === bookId);
}

/** The remote read is explicit, shallow, and entirely in a private Git
 * directory. No ordinary Vault refs, index, FETCH_HEAD or files are changed.
 * The current tree must match its exact remote ref before and after reading. */
export async function receiveScopeSnapshot(
  remote: string,
  ref: string,
  previous: string | undefined,
  signal: AbortSignal,
  invoke: ScopeInvocation,
  checkCurrent: () => void | Promise<void>,
  keep: (entry: Entry) => boolean,
) {
  return withPrivateScopeRepository(
    signal,
    async (git) => {
      await checkCurrent();
      const tip = await readScopeTip(git, invoke, remote, ref, signal);
      if (!tip) throw errors.notFound("此远端尚无专用资料快照");
      if (previous !== undefined && tip !== previous) throw errors.versionConflict("远端资料快照已变化，请重新读取");
      await invoke(
        git,
        ["fetch", "--quiet", "--depth=1", "--no-tags", "--no-recurse-submodules", "--no-write-fetch-head", remote, ref],
        signal,
      );
      const files = new Map<string, Uint8Array>();
      const manifest = await validateScopeSnapshot(git, tip, ref, signal, (entry, bytes) => {
        if (keep(entry)) files.set(entry.path, Buffer.from(bytes));
      });
      if ((await readScopeTip(git, invoke, remote, ref, signal)) !== tip)
        throw errors.versionConflict("远端资料快照已变化，请重新读取");
      await checkCurrent();
      signal.throwIfAborted();
      return { tip, manifest, files };
    },
    checkCurrent,
  );
}

export function receiveSummary(
  result: Awaited<ReturnType<typeof receiveScopeSnapshot>>,
  id: string,
  remote: string,
  ref: string,
) {
  const { manifest, tip, files } = result;
  const books = new Map<string, { id: string; hasBody: boolean; attachments: number }>();
  for (const row of manifest.entries) {
    const kind = ledgerKind(row.path);
    if (!kind || row.path === indexPath) continue;
    const book = row.path.split("/")[3]!;
    const item = books.get(book) ?? { id: book, hasBody: false, attachments: 0 };
    if (kind === "ledger-records") item.hasBody = true;
    else item.attachments++;
    books.set(book, item);
  }
  const portable = files.get(MCP_PORTABLE_SYNC_PATH);
  if (manifest.selection.includeMcpPortable && !portable) throw errors.invalidInput("MCP 便携声明未完整读取");
  const portableSources = portable
    ? portableDeclaration.parse(JSON.parse(Buffer.from(portable).toString("utf8"))).sources
    : [];
  return ScopeReceivePreview.parse({
    id,
    remote,
    ref,
    commit: tip,
    selection: manifest.selection,
    files: manifest.entries,
    indexPresent: manifest.entries.some((row) => row.path === indexPath),
    books: [...books.values()],
    portableSources,
  });
}
