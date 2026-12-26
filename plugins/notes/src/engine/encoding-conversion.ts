import { errors } from "@huhu/contracts";
import { readAsset, versionOf, type VaultFiles } from "@huhu/vault";
import {
  legacyTextEncodings,
  NO_EXT_TEXT_PROBE_LIMIT,
  textViewerLimit,
  type LegacyTextEncoding,
} from "../shared/text-encoding.js";
import { textEncodingOf } from "./text-encoding.js";

export function encodingFile(files: VaultFiles, rel: string) {
  const limit = textViewerLimit(rel);
  if (limit === null) throw errors.invalidInput("只能探测受支持的文本文件");
  const { bytes } = readAsset(files.root, rel, 0, limit, undefined, limit);
  const state = textEncodingOf(bytes);
  const encodings =
    state === "encoding"
      ? legacyTextEncodings
      : state === "binary" && limit !== NO_EXT_TEXT_PROBE_LIMIT
        ? (["utf-16le", "utf-16be"] as const)
        : [];
  return { bytes, state, encodings, version: versionOf(bytes), limit };
}

export function decodedEncoding(files: VaultFiles, rel: string, encoding: LegacyTextEncoding, expectedVersion: string) {
  const file = encodingFile(files, rel);
  if (file.version !== expectedVersion) throw errors.versionConflict(file.version);
  if (!file.encodings.some((candidate) => candidate === encoding))
    throw errors.invalidInput("此文件无需转换编码或不支持所选编码");
  const [first, second] = file.bytes;
  if (
    (first === 0xff && second === 0xfe && encoding !== "utf-16le") ||
    (first === 0xfe && second === 0xff && encoding !== "utf-16be")
  ) {
    throw errors.invalidInput("所选编码与文件的 UTF-16 BOM 不符");
  }
  let text: string;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(file.bytes);
  } catch {
    throw errors.invalidInput("无法按所选编码无损解码文件");
  }
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0c && code !== 0x0d) {
      throw errors.invalidInput("解码结果包含二进制内容，请检查所选编码");
    }
  }
  const converted = Buffer.from(text);
  if (converted.length > file.limit) throw errors.invalidInput("转换后的 UTF-8 文本超过此文件类型的容量上限");
  return { ...file, converted, text };
}
