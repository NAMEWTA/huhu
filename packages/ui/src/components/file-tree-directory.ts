export interface FileTreeEntry {
  /** 相对于数据源根目录的路径。 */
  path: string;
  kind: "file" | "directory";
  label?: string;
  title?: string;
  detail?: string;
  disabled?: boolean;
}

export interface FileTreePage {
  entries: readonly FileTreeEntry[];
  nextCursor?: string | undefined;
  truncated?: boolean;
  /** 目录导航可能只列子目录。用来源的计数区分空目录与仅含文件。 */
  empty?: boolean;
}

export type LoadFileTreePage = (
  directory: string,
  cursor: string | undefined,
  signal: AbortSignal,
) => Promise<FileTreePage>;

export interface FileTreeDirectory {
  page?: FileTreePage;
  pending: boolean;
  error?: string;
}

/** 每个实例绑定一个来源。刷新可取消旧请求，分页失败时保留已经读到的条目。 */
export function createFileTreeDirectories() {
  let snapshot = new Map<string, FileTreeDirectory>();
  const requests = new Map<string, AbortController>();
  const listeners = new Set<() => void>();

  function update(path: string, state: FileTreeDirectory) {
    snapshot = new Map(snapshot).set(path, state);
    for (const listener of listeners) listener();
  }

  async function read(path: string, load: LoadFileTreePage, action: "open" | "more" | "refresh") {
    const previous = snapshot.get(path)?.page;
    const cursor = action === "more" ? previous?.nextCursor : undefined;
    if (action === "more" && (!cursor || requests.has(path))) return;
    if (action === "open" && snapshot.has(path)) return;
    requests.get(path)?.abort();
    const request = new AbortController();
    requests.set(path, request);
    update(path, { pending: true, ...(previous && { page: previous }) });
    try {
      const page = await load(path, cursor, request.signal);
      if (request.signal.aborted) return;
      if (cursor && previous) {
        const entries = new Map(previous.entries.map((entry) => [entry.path, entry]));
        for (const entry of page.entries) entries.set(entry.path, entry);
        const stalled = page.nextCursor === cursor;
        update(path, {
          pending: false,
          page: { ...page, entries: [...entries.values()], ...(stalled && { nextCursor: undefined, truncated: true }) },
        });
      } else {
        update(path, { pending: false, page });
      }
    } catch (error) {
      if (request.signal.aborted) return;
      update(path, {
        pending: false,
        ...(previous && { page: previous }),
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (requests.get(path) === request) requests.delete(path);
    }
  }

  return {
    read,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    abort() {
      for (const [path, request] of requests) {
        request.abort();
        const page = snapshot.get(path)?.page;
        snapshot = new Map(snapshot);
        if (page) snapshot.set(path, { pending: false, page });
        else snapshot.delete(path);
      }
      requests.clear();
    },
  };
}
