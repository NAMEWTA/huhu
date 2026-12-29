import { randomUuidV4, type EngineClient } from "@huhu/workbench";
import type { Recognition, ToolCredential } from "../engine/descriptors.js";
import { BLOCK_SIZE, type Purpose } from "../shared.js";

function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result).split(",")[1] ?? ""), { once: true });
    reader.addEventListener("error", () => reject(new Error("无法读取文件")), { once: true });
    reader.readAsDataURL(blob);
  });
}

export async function upload(
  engine: EngineClient,
  file: File,
  purpose: Purpose,
  credential: ToolCredential,
  signal: AbortSignal,
  progress: (sent: number) => void,
  submitted: () => void,
) {
  const uploadId = randomUuidV4();
  const options = { write: true, signal };
  try {
    for (let offset = 0; offset < file.size; offset += BLOCK_SIZE) {
      const chunk = file.slice(offset, offset + BLOCK_SIZE);
      const data = await encode(chunk);
      signal.throwIfAborted();
      const { received } = await engine.call<{ received: number }>(
        "tools.ocr.stage",
        { uploadId, offset, data },
        options,
      );
      if (received !== offset + chunk.size) throw new Error("文件片段不完整");
      progress(received);
    }
    signal.throwIfAborted();
    submitted();
    return await engine.call<Recognition>(
      "tools.ocr.recognize",
      {
        uploadId,
        fileName: file.name,
        size: file.size,
        purpose,
        credential,
      },
      options,
    );
  } catch (error) {
    // The engine consumes the handle once. Failed or interrupted transfers also expire on their own.
    void engine.call("tools.ocr.discard", { uploadId }, { write: true }).catch(() => undefined);
    throw error;
  }
}
