import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { createRequestId, type EngineClient } from "@huhu/workbench";
import type { FileSession } from "../shared/files.js";

const fallbackBytes = 32 * 1024 * 1024;
type Page = { dataBase64: string; size: number; nextOffset: number; revision: string; sha256: string } & ({ eof: false } | { eof: true; fileSha256: string });
type State = "selecting" | "downloading" | "saving" | "cancelling" | "done" | "cancelled" | "failed";
type Download = { id: string; name: string; size: number; bytes: number; state: State; error?: string };
const finished = new Set<State>(["done", "cancelled", "failed"]);

const perEngine = new WeakMap<EngineClient, BrowserDownloads>();

export function browserDownloads(engine: EngineClient): BrowserDownloads {
  let downloads = perEngine.get(engine);
  if (!downloads) {
    downloads = new BrowserDownloads(engine);
    perEngine.set(engine, downloads);
  }
  return downloads;
}

class BrowserDownloads {
  private entries: Download[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly controllers = new Map<string, AbortController>();

  constructor(private readonly engine: EngineClient) {}

  snapshot = () => this.entries;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private update(download: Download) {
    const recent = this.entries.filter(({ id }) => id !== download.id);
    const terminal = [download, ...recent].filter(({ state }) => finished.has(state)).slice(0, 4);
    this.entries = [download, ...recent].filter((entry) => !finished.has(entry.state) || terminal.includes(entry));
    for (const notify of this.listeners) notify();
  }

  cancel(id: string) {
    const current = this.entries.find((download) => download.id === id);
    if (current?.state !== "selecting" && current?.state !== "downloading") return;
    this.update({ ...current, state: "cancelling" });
    this.controllers.get(id)?.abort();
  }

  async start(session: FileSession, remotePath: string, name: string, size: number) {
    if (this.controllers.size >= 4) throw new Error("同时下载的文件过多。");
    const id = createRequestId();
    const controller = new AbortController();
    this.controllers.set(id, controller);
    let current: Download = { id, name, size, bytes: 0, state: "selecting" };
    const show = (change: Partial<Download>) => {
      current = { ...current, ...change };
      this.update(current);
    };
    show({});
    try {
      await downloadClientFile(this.engine, session, remotePath, current, controller.signal, show);
      show({ state: "done" });
    } catch (error) {
      if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) show({ state: "cancelled" });
      else show({ state: "failed", error: error instanceof Error ? error.message : "浏览器下载失败。" });
    } finally {
      this.controllers.delete(id);
    }
  }
}

async function downloadClientFile(engine: EngineClient, session: FileSession, remotePath: string, { id: transferId, name, size }: Download, signal: AbortSignal, show: (change: Partial<Download>) => void) {
  const picker = (window as Window & { showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
  let file: FileSystemFileHandle | undefined;
  if (typeof picker === "function") {
    try {
      file = await picker.call(window, { suggestedName: name });
    } catch (error) {
      if (!(error instanceof DOMException) || !["SecurityError", "NotAllowedError", "NotSupportedError"].includes(error.name)) throw error;
    }
  }
  if (!file && size > fallbackBytes) throw new Error("此浏览器可下载至多 32 MiB 的单个文件。更大的文件请用桌面端，或在支持浏览器文件保存的安全来源中打开。");
  signal.throwIfAborted();
  const writer = file ? await file.createWritable() : undefined;
  let copy: FileSession | undefined;
  let reading = false;
  const parts: BlobPart[] = [];
  try {
    signal.throwIfAborted();
    // One lease keeps the selected remote connection across file panel or tab changes.
    copy = await engine.call<FileSession>("ssh.fileSessions.open", { fromFileSessionId: session.fileSessionId }, { write: true });
    signal.throwIfAborted();
    show({ state: "downloading" });
    const digest = sha256.create();
    let offset = 0;
    let expectedRevision: string | undefined;
    while (true) {
      reading = true;
      const page = await engine.call<Page>(
        "ssh.sftp.download",
        {
          fileSessionId: copy.fileSessionId,
          transferId,
          remotePath,
          offset,
          ...(expectedRevision && { expectedRevision }),
        },
        { write: true, signal },
      );
      signal.throwIfAborted();
      const bytes = Uint8Array.from(atob(page.dataBase64), (character) => character.charCodeAt(0));
      if (bytes.length !== page.size || offset + page.size !== page.nextOffset || bytesToHex(sha256(bytes)) !== page.sha256 || (!page.eof && page.nextOffset <= offset)) {
        throw new Error("下载块的偏移、长度或摘要不一致。");
      }
      expectedRevision = page.revision;
      offset = page.nextOffset;
      if (offset > size || (page.eof && offset !== size)) throw new Error("远端文件大小已变化，请刷新后重新下载。");
      digest.update(bytes);
      if (page.eof && bytesToHex(digest.digest()) !== page.fileSha256) throw new Error("远端文件整文件摘要不符，未保存下载");
      if (writer) await writer.write(bytes);
      else {
        if (offset > fallbackBytes) throw new Error("此浏览器的下载超出 32 MiB 上限。");
        parts.push(bytes);
      }
      signal.throwIfAborted();
      show({ bytes: offset });
      if (page.eof) break;
    }
    show({ state: "saving" });
    if (writer) await writer.close();
    else {
      const url = URL.createObjectURL(new Blob(parts, { type: "application/octet-stream" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  } catch (error) {
    await Promise.all([copy && reading ? engine.call("ssh.sftp.cancel", { fileSessionId: copy.fileSessionId, transferId }, { write: true }).catch(() => undefined) : undefined, writer?.abort().catch(() => undefined)]);
    throw error;
  } finally {
    if (copy) await engine.call("ssh.fileSessions.close", { fileSessionId: copy.fileSessionId }, { write: true }).catch(() => undefined);
  }
}
