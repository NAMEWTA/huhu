import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { CapabilityResultSchema } from "@huhu/contracts";
import { boot } from "@huhu/engine";
import { expect, test } from "vitest";
import { seedPluginPreferences } from "../../engine/test/fixtures/plugin-preferences.js";

test("私有 CLI 无法调用已退役的专用凭据启动入口", async () => {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-cli-terminal-"));
  seedPluginPreferences(vault, { automations: true, homecli: true });
  const engine = await boot({ vaultPath: vault, create: true });
  try {
    const bundle = process.env["HUHU_CLI_TEST_BUNDLE"];
    const entry = bundle
      ? [bundle]
      : [createRequire(import.meta.url).resolve("tsx/cli"), path.resolve(import.meta.dirname, "../src/bin.ts")];
    for (const name of ["automations.terminal.external.run", "homecli.sessions.launchProtected"]) {
      const attempt = promisify(execFile)(process.execPath, [...entry, "call", name, "--vault", vault, "--json"], {
        timeout: 20_000,
        windowsHide: true,
      });
      await expect(attempt).rejects.toMatchObject({ code: 1 });
      const result = await attempt.catch((e: { stdout: string }) => e);
      expect(CapabilityResultSchema.parse(JSON.parse(result.stdout))).toMatchObject({
        ok: false,
        error: { code: "CAPABILITY_NOT_FOUND" },
      });
    }
  } finally {
    await engine.shutdown();
    rmSync(vault, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}, 60_000);
