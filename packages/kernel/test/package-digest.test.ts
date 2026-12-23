import { createReadStream, existsSync, statSync, writeFileSync, readdirSync, type ReadStream } from "node:fs";
import path from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import { vi, expect, test } from "vitest";
import { publicTransferFixture } from "./fixtures/public-transfer.js";
import { CapabilityRegistry } from "../src/capabilities/define.js";
import { registerPackageCapabilities } from "../src/capabilities/package.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, createReadStream: vi.fn(fs.createReadStream) };
});
test.each(["export", "import"])("%s 摘要中途取消，停止读流并保留已发布原件", async (phase) => {
  const f = await publicTransferFixture();
  const registry = new CapabilityRegistry();
  registerPackageCapabilities(registry, f.vault);
  writeFileSync(path.join(f.vault.root, "payload.bin"), randomBytes(512 * 1024));
  const stop = new AbortController();
  const call = async (name: string, input: unknown) => {
    const cap = registry.get("vault." + name + "Package")!;
    return cap.handler(
      { caller: "cli", subject: "cli", signal: stop.signal, requestId: randomUUID() },
      cap.input.parse(input),
    );
  };
  const packageId = randomUUID(),
    restoreId = randomUUID();
  const saved = phase === "import" ? ((await call("export", { packageId })) as { sha256: string }) : null;
  const fs = await vi.importActual<typeof import("node:fs")>("node:fs");
  let source: ReadStream | undefined;
  vi.mocked(createReadStream).mockImplementationOnce((file, options) => {
    source = fs.createReadStream(file, options);
    source.once("data", () => stop.abort());
    return source;
  });
  await expect(
    call(phase, saved ? { packageId, restoreId, expectedSha256: saved.sha256 } : { packageId }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(source?.destroyed).toBe(true);
  const archive = String(source!.path);
  expect(existsSync(archive)).toBe(true);
  expect(source!.bytesRead).toBeLessThan(statSync(archive).size);
  expect(readdirSync(path.dirname(archive))).toEqual([packageId + ".zip"]);
});
