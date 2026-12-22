/** framed 模式帧：`[channel u32 LE][kind u8][len u32 LE][payload]`，payload 至多 16 MiB（herdr-core schema/README.md）。 */
export const FrameKind = { DATA: 0, CREDIT: 1, CLOSE: 2, RESIZE: 3, FOCUS: 4, FACTS: 5, AUTOMATIC_INPUT: 6 } as const;
export const MAX_PAYLOAD = 16 * 1024 * 1024;
const HEADER = 9;

export interface Frame {
  channel: number;
  kind: number;
  payload: Buffer;
}

export function encodeFrame(f: Frame): Buffer {
  if (f.payload.length > MAX_PAYLOAD) throw new RangeError("帧载荷超过 16 MiB");
  const out = Buffer.allocUnsafe(HEADER + f.payload.length);
  out.writeUInt32LE(f.channel, 0);
  out.writeUInt8(f.kind, 4);
  out.writeUInt32LE(f.payload.length, 5);
  f.payload.copy(out, HEADER);
  return out;
}

export const creditFrame = (channel: number, consumed: number): Buffer => {
  const p = Buffer.alloc(4);
  p.writeUInt32LE(consumed, 0);
  return encodeFrame({ channel, kind: FrameKind.CREDIT, payload: p });
};

export const resizeFrame = (channel: number, cols: number, rows: number): Buffer => {
  const p = Buffer.alloc(4);
  p.writeUInt16LE(cols, 0);
  p.writeUInt16LE(rows, 2);
  return encodeFrame({ channel, kind: FrameKind.RESIZE, payload: p });
};

/** 增量解码器：字节流任意切分都能还原帧；长度非法抛错。 */
export class FrameDecoder {
  private readonly header = Buffer.allocUnsafe(HEADER);
  private used = 0;
  private payload: Buffer | undefined;
  push(chunk: Buffer): Frame[] {
    const frames: Frame[] = [];
    let offset = 0;
    while (offset < chunk.length) {
      if (!this.payload) {
        const n = chunk.copy(this.header, this.used, offset, offset + HEADER - this.used);
        offset += n;
        this.used += n;
        if (this.used < HEADER) break;
        const len = this.header.readUInt32LE(5);
        if (len > MAX_PAYLOAD) throw new RangeError(`帧长度非法：${len}`);
        this.payload = Buffer.allocUnsafe(len);
        this.used = 0;
      }
      const n = chunk.copy(this.payload, this.used, offset, offset + this.payload.length - this.used);
      this.used += n;
      offset += n;
      if (this.used < this.payload.length) break;
      frames.push({ channel: this.header.readUInt32LE(0), kind: this.header.readUInt8(4), payload: this.payload });
      this.payload = undefined;
      this.used = 0;
    }
    return frames;
  }
}
