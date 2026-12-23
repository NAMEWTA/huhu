import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect, vi } from "vitest";
import { uploadSshFile } from "../src/commands/ssh-files.js";

test.each(["resumed", "complete", "bad-offset", "bad-receipt"])(
  "上传 %s 校验完整源摘要、原意图和回执，仅发送剩余块",
  async (mode) => {
    const root = mkdtempSync(path.join(tmpdir(), "ssh-resume-"));
    const source = Buffer.from("ABCDEFGHIJ");
    const localPath = path.join(root, "source");
    const intentKey = randomUUID();
    const sha256 = createHash("sha256").update(source).digest("hex");
    const sent: { offset: number; dataBase64: string }[] = [];
    let start: unknown;
    writeFileSync(localPath, source);
    vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => {
      const { capability, input } = JSON.parse(String(options.body));
      let data: unknown;
      if (capability.endsWith(".start")) {
        start = input;
        data = {
          transferId: "t",
          offset: mode === "complete" ? 10 : mode === "bad-offset" ? 3 : 4,
          maxBytes: 100,
          chunkBytes: 4,
        };
      } else if (capability.endsWith(".chunk")) {
        sent.push(input);
        data = { offset: input.offset + Buffer.from(input.dataBase64, "base64").length };
      } else data = { transferId: "t", size: 10, sha256: mode === "bad-receipt" ? "bad" : sha256 };
      return Response.json({ ok: true, data });
    });
    try {
      const result = await uploadSshFile(
        { baseUrl: "http://localhost", token: "fixture" },
        { localPath, intentKey, fileSessionId: "session", remotePath: "target" },
      );
      expect(start).toMatchObject({ intentKey, sourceSha256: sha256, size: 10 });
      expect(result.ok).toBe(!mode.startsWith("bad-"));
      expect(sent.map(({ offset, dataBase64 }) => [offset, Buffer.from(dataBase64, "base64").toString()])).toEqual(
        mode === "complete" || mode === "bad-offset"
          ? []
          : [
              [4, "EFGH"],
              [8, "IJ"],
            ],
      );
    } finally {
      vi.unstubAllGlobals();
      rmSync(root, { recursive: true, force: true });
    }
  },
);
