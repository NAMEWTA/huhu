import type { HuhuEvent } from "@huhu/contracts";

export const REPLAY_BUFFER = 1000;
export const EVENT_REPLAY_BYTES = 4 * 1024 * 1024;
export const EVENT_SOCKET_BYTES = 1024 * 1024;
const MAX_SERVER_FRAME_HEADER_BYTES = 10;

export interface SeqEvent {
  seq: number;
  event: HuhuEvent;
}

export interface EventFrame {
  text: string;
  bytes: number;
}

export function eventFrame(message: object): EventFrame {
  const text = JSON.stringify(message);
  return { text, bytes: Buffer.byteLength(text) + MAX_SERVER_FRAME_HEADER_BYTES };
}

type ReplayEvent = SeqEvent & { frame: EventFrame };

/** Bound recent events by count and encoded bytes. A past gap requires a fresh workbench snapshot. */
export class EventReplay {
  private buffer: (ReplayEvent | undefined)[] = [];
  private count = 0;
  private bytes = 0;
  private seq = 0;
  /** 每次监听器启动生成代次，带回不同代次的客户端需要重读快照。 */
  readonly epoch = Math.random().toString(36).slice(2, 10);

  expire() {
    // Reserve a gap so every client carrying a pre-expiry cursor must resync.
    this.seq++;
    this.releaseFrames();
  }

  releaseFrames() {
    this.buffer = [];
    this.count = 0;
    this.bytes = 0;
  }

  frame(seq: number, event: HuhuEvent): EventFrame {
    // Never expose the shared bus counter. The same journal position has the same wire ID on replay.
    return eventFrame({ ...event, seq, id: this.epoch + "-" + seq });
  }

  push(event: HuhuEvent): SeqEvent & { frame?: EventFrame } {
    const entry = { seq: ++this.seq, event };
    const frame = this.frame(entry.seq, event);
    if (frame.bytes > EVENT_SOCKET_BYTES) {
      // A single frame that exceeds the connection budget cannot be replayed.
      this.releaseFrames();
      return entry;
    }
    const wire = { ...entry, frame };
    while (this.count === REPLAY_BUFFER || this.bytes + frame.bytes > EVENT_REPLAY_BYTES) {
      const head = (this.seq - 1 - this.count) % REPLAY_BUFFER;
      this.bytes -= this.buffer[head]!.frame.bytes;
      this.buffer[head] = undefined;
      this.count--;
    }
    this.buffer[(this.seq - 1) % REPLAY_BUFFER] = wire;
    this.count++;
    this.bytes += frame.bytes;
    return wire;
  }

  get lastSeq(): number {
    return this.seq;
  }

  since(lastSeq: number): { resync: true } | { resync: false; events: ReplayEvent[] } {
    const oldest = this.seq - this.count + 1;
    if (!Number.isInteger(lastSeq) || lastSeq < 0 || lastSeq > this.seq || lastSeq < oldest - 1)
      return { resync: true };
    return {
      resync: false,
      events: Array.from({ length: this.seq - lastSeq }, (_, i) => this.buffer[(lastSeq + i) % REPLAY_BUFFER]!),
    };
  }
}
