import { errors } from "@huhu/contracts";
import { BLOCK_SIZE, MAX_FILE } from "../shared.js";

interface Upload {
  chunks: Uint8Array<ArrayBuffer>[];
  bytes: number;
  expiry: NodeJS.Timeout;
}

/** Per plugin instance. Neither disk nor a user-supplied path is involved. */
export class Uploads {
  private pending = new Map<string, Upload>();
  private bytes = 0;

  append(id: string, offset: number, data: string) {
    let upload = this.pending.get(id);
    if (offset !== (upload?.bytes ?? 0)) throw errors.invalidInput("文件片段顺序错误或已过期，请重新选择文件。");
    const chunk = Buffer.from(data, "base64");
    if (!chunk.length || chunk.length > BLOCK_SIZE || chunk.toString("base64") !== data)
      throw errors.invalidInput("无法读取文件片段。");
    if (this.bytes + chunk.length > MAX_FILE || (!upload && this.pending.size >= 4))
      throw errors.invalidInput("临时文件空间已满，请等待其他识别完成或两分钟后再试。");
    if (upload && upload.chunks.at(-1)?.length !== BLOCK_SIZE) throw errors.invalidInput("文件片段长度不正确。");
    if (!upload) {
      const expiry = setTimeout(() => this.discard(id), 120_000).unref();
      upload = { chunks: [], bytes: 0, expiry };
      this.pending.set(id, upload);
    }
    upload.expiry.refresh();
    upload.chunks.push(chunk);
    upload.bytes += chunk.length;
    this.bytes += chunk.length;
    return { received: upload.bytes };
  }

  take(id: string, size: number) {
    const upload = this.pending.get(id);
    if (!upload || upload.bytes !== size) throw errors.invalidInput("文件不完整或已过期，请重新选择文件。");
    this.discard(id);
    return new Blob(upload.chunks);
  }

  discard(id: string) {
    const upload = this.pending.get(id);
    if (!upload) return false;
    clearTimeout(upload.expiry);
    this.bytes -= upload.bytes;
    return this.pending.delete(id);
  }

  clear() {
    for (const id of this.pending.keys()) this.discard(id);
  }
}
