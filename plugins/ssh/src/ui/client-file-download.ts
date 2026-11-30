import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { createRequestId, type EngineClient } from "@huhu/workbench";
import type { FileSession } from "../shared/files.js";

const fallbackBytes = 32 * 1024 * 1024;
type Page = { dataBase64: string; size: number; nextOffset: number; eof: boolean; revision: string; sha256: string };

export async function downloadClientFile(engine: EngineClient, session: FileSession, remotePath: string, name: string, size: number) {
  const picker = (window as Window & { showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
  if (!picker && size > fallbackBytes) throw new Error("此浏览器可下载至多 32 MiB 的单个文件。更大的文件请用桌面端，或在支持浏览器文件保存的安全来源中打开。");
  const file = picker ? await picker.call(window, { suggestedName: name }) : undefined;
  const writer = file ? await file.createWritable() : undefined;
  let copy: FileSession | undefined;
  const parts: BlobPart[] = [];
  try {
    copy = await engine.call<FileSession>("ssh.fileSessions.open", { fromFileSessionId: session.fileSessionId }, { write: true });
    let offset = 0;
    let expectedRevision: string | undefined;
    while (true) {
      const page = await engine.call<Page>("ssh.sftp.download", {
        fileSessionId: copy.fileSessionId,
        transferId: createRequestId(),
        remotePath,
        offset,
        ...(expectedRevision && { expectedRevision }),
      });
      const bytes = Uint8Array.from(atob(page.dataBase64), (character) => character.charCodeAt(0));
      if (bytes.length !== page.size || offset + page.size !== page.nextOffset || bytesToHex(sha256(bytes)) !== page.sha256 || (!page.eof && page.nextOffset <= offset)) {
        throw new Error("下载块的偏移、长度或摘要不一致。");
      }
      expectedRevision = page.revision;
      offset = page.nextOffset;
      if (writer) await writer.write(bytes);
      else {
        if (offset > fallbackBytes) throw new Error("此浏览器的下载超出 32 MiB 上限。");
        parts.push(bytes);
      }
      if (page.eof) break;
    }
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
    await writer?.abort().catch(() => undefined);
    throw error;
  } finally {
    if (copy) await engine.call("ssh.fileSessions.close", { fileSessionId: copy.fileSessionId }, { write: true }).catch(() => undefined);
  }
}
