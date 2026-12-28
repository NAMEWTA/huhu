import type { PackageManifest } from "../../../packages/vault/src/package/package.js";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";

// Read the written ZIP independently of the exporter's in-memory receipt.
export function packageManifest(zip: string): PackageManifest {
  const fromVault = createRequire(path.resolve(import.meta.dirname, "../../../packages/vault/package.json"));
  const { unzipSync } = fromVault("fflate") as {
    unzipSync(data: Buffer, options: { filter(entry: { name: string }): boolean }): Record<string, Uint8Array>;
  };
  const key = "huhu-package.json";
  const files = unzipSync(readFileSync(zip), { filter: ({ name }) => name === key });
  return JSON.parse(Buffer.from(files[key]!).toString("utf8")) as PackageManifest;
}
