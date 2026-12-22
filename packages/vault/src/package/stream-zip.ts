import { fstatSync, readSync } from "node:fs";
import { crc32 } from "node:zlib";
import { errors } from "@huhu/contracts";
import { Inflate } from "fflate";
import { normalizeRelPath } from "../paths.js";

type Entry = { offset: number; packed: number; size: number; method: number; crc: number };
function invalid(message = "不是有效的 zip 文件"): never {
  throw errors.invalidInput("数据包无效：" + message);
}

export function packageKey(name: string) {
  let normalized: string;
  try {
    normalized = normalizeRelPath(name);
  } catch {
    return invalid("非法路径：" + name);
  }
  if (normalized !== name) invalid("路径不规范：" + name);
  return name.normalize("NFC").toLowerCase();
}

// Positional reads avoid retaining the archive, including the central directory.
// Bound each read independently of untrusted size fields.
function read(fd: number, position: number, length: number) {
  const buffer = Buffer.allocUnsafe(length);
  for (let n = 0; n < length;) {
    const got = readSync(fd, buffer, n, length - n, position + n);
    if (!got) invalid();
    n += got;
  }
  return buffer;
}

function directory(fd: number) {
  const size = fstatSync(fd).size;
  const tail = read(fd, Math.max(0, size - 65557), Math.min(size, 65557));
  const index = tail.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  if (index < 0 || index + 22 > tail.length || index + 22 + tail.readUInt16LE(index + 20) !== tail.length || tail.readUInt32LE(index + 4) !== 0 || tail.readUInt16LE(index + 8) !== tail.readUInt16LE(index + 10)) invalid();
  let end = size - tail.length + index;
  let count = tail.readUInt16LE(index + 10);
  let bytes = tail.readUInt32LE(index + 12);
  let offset = tail.readUInt32LE(index + 16);
  if (end >= 20) {
    const locator = read(fd, end - 20, 20);
    if (locator.readUInt32LE() === 0x07064b50) {
      const pos = Number(locator.readBigUInt64LE(8));
      if (!Number.isSafeInteger(pos) || pos + 56 > end - 20) invalid();
      const footer = read(fd, pos, 56);
      if (footer.readUInt32LE() !== 0x06064b50 || footer.readBigUInt64LE(16) !== 0n || footer.readBigUInt64LE(24) !== footer.readBigUInt64LE(32)) invalid();
      end = pos;
      count = Number(footer.readBigUInt64LE(32));
      bytes = Number(footer.readBigUInt64LE(40));
      offset = Number(footer.readBigUInt64LE(48));
    }
  }
  if (offset + bytes !== end || count * 46 > bytes) invalid();
  return { offset, count, end };
}

function sizes(record: Buffer, extra: Buffer) {
  const fields = [record.readUInt32LE(24), record.readUInt32LE(20), record.readUInt32LE(42)];
  if (fields.includes(0xffffffff)) {
    let values: Buffer | undefined;
    for (let i = 0; i + 4 <= extra.length;) {
      const size = extra.readUInt16LE(i + 2);
      if (extra.readUInt16LE(i) === 1) {
        values = extra.subarray(i + 4, i + 4 + size);
        break;
      }
      i += size + 4;
    }
    for (const [i, field] of fields.entries()) {
      if (field !== 0xffffffff) continue;
      if (!values || values.length < 8) invalid();
      fields[i] = Number(values.readBigUInt64LE());
      values = values.subarray(8);
    }
  }
  return { size: fields[0]!, packed: fields[1]!, local: fields[2]! };
}

// Validate both names and both size declarations. Streaming ZipDeflate writes
// a descriptor after the payload, so the local header may contain zeroes.
export function* packageEntries(fd: number, manifest: string, maxFile: number, maxTotal: number) {
  const { offset, count, end } = directory(fd);
  const entries = new Map<string, Entry>();
  const ranges: { start: number; end: number; descriptor: boolean; entry: Entry }[] = [];
  const keys = new Set<string>();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let cursor = offset;
  let expanded = 0;
  for (let i = 0; i < count; i++) {
    if (i % 64 === 0) yield;
    if (cursor + 46 > end) invalid();
    const record = read(fd, cursor, 46);
    const flags = record.readUInt16LE(8);
    const method = record.readUInt16LE(10);
    if (record.readUInt32LE() !== 0x02014b50 || flags & 1 || (method !== 0 && method !== 8) || record.readUInt16LE(34) !== 0) invalid();
    const length = record.readUInt16LE(28);
    const extra = record.readUInt16LE(30);
    const raw = read(fd, cursor + 46, length);
    let name: string;
    try {
      name = decoder.decode(raw);
    } catch {
      return invalid();
    }
    const key = packageKey(name);
    if (keys.has(key)) invalid("重复路径：" + name);
    keys.add(key);
    const { size, packed, local } = sizes(record, read(fd, cursor + 46 + length, extra));
    cursor += 46 + length + extra + record.readUInt16LE(32);
    if (size > maxFile) invalid("文件过大：" + name);
    if (name !== manifest) expanded += size;
    if (expanded > maxTotal) invalid("解压后总大小超过 4 GiB");
    if (local + 30 + length + packed > offset || (method === 0 && packed !== size)) invalid();
    const header = read(fd, local, 30);
    if (header.readUInt32LE() !== 0x04034b50 || header.readUInt16LE(6) !== flags || header.readUInt16LE(8) !== method || header.readUInt16LE(26) !== length || !raw.equals(read(fd, local + 30, length))) invalid();
    const data = local + 30 + length + header.readUInt16LE(28);
    const crc = record.readUInt32LE(16);
    if (data + packed > offset) invalid();
    if (!(flags & 8)) {
      const localSize = header.readUInt32LE(22),
        localPacked = header.readUInt32LE(18);
      if (header.readUInt32LE(14) !== crc || (localSize !== 0xffffffff && localSize !== size) || (localPacked !== 0xffffffff && localPacked !== packed)) invalid();
    }
    const entry = { offset: data, packed, size, method, crc };
    entries.set(name, entry);
    ranges.push({ start: local, end: data + packed, descriptor: Boolean(flags & 8), entry });
  }
  if (cursor !== end) invalid();
  // The directory may be in a different order. Reject overlapping records,
  // unlisted local entries and mismatched streaming descriptors before staging.
  ranges.sort((a, b) => a.start - b.start);
  if (ranges[0]?.start !== 0) invalid();
  for (const [i, range] of ranges.entries()) {
    const length = (ranges[i + 1]?.start ?? offset) - range.end;
    if (!range.descriptor) {
      if (length !== 0) invalid();
      continue;
    }
    if (![12, 16, 20, 24].includes(length)) invalid();
    const bytes = read(fd, range.end, length);
    const start = length === 16 || length === 24 ? 4 : 0;
    if (start && bytes.readUInt32LE() !== 0x08074b50) invalid();
    const { crc, packed, size } = range.entry;
    if (bytes.readUInt32LE(start) !== crc) invalid();
    if (length - start === 12) {
      if (bytes.readUInt32LE(start + 4) !== packed || bytes.readUInt32LE(start + 8) !== size) invalid();
    } else if (bytes.readBigUInt64LE(start + 4) !== BigInt(packed) || bytes.readBigUInt64LE(start + 12) !== BigInt(size)) invalid();
  }
  return entries;
}

export function* extractEntry(fd: number, entry: Entry, consume: (bytes: Uint8Array) => void) {
  let bytes = 0,
    crc = 0;
  const accept = (chunk: Uint8Array) => {
    bytes += chunk.length;
    if (bytes > entry.size) invalid("文件大小超过声明值");
    crc = crc32(chunk, crc);
    consume(chunk);
  };
  // Small compressed inputs also bound transient output for highly compressible data.
  const inflate = entry.method === 8 ? new Inflate(accept) : undefined;
  let checkpoint = 0;
  for (let position = 0; position < entry.packed;) {
    const chunk = read(fd, entry.offset + position, Math.min(inflate ? 8192 : 65536, entry.packed - position));
    position += chunk.length;
    if (inflate) {
      try {
        inflate.push(chunk, position === entry.packed);
      } catch (error) {
        if (error instanceof Error && "code" in error && typeof error.code === "number") invalid();
        throw error;
      }
    } else accept(chunk);
    if (position + bytes - checkpoint >= 1048576) {
      checkpoint = position + bytes;
      yield;
    }
  }
  if (bytes !== entry.size || crc !== entry.crc || (inflate && !entry.packed)) invalid("zip 条目长度或校验码不符");
}
