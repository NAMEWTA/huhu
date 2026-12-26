import { existsSync, mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { run } from "../src/main.js";

test.skipIf(process.platform !== "linux")(
  "serve checks the selected state directory before opening a Vault",
  async () => {
    using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-serve-"));
    const vault = path.join(directory.path, "vault");
    mkdirSync(vault);
    const fromEnv = path.join(directory.path, "state");
    vi.stubEnv("HUHU_STATE_DIR", fromEnv);
    try {
      for (const [state, reason] of [
        ["relative", "绝对路径"],
        [path.join(vault, "state"), "Vault 外"],
      ] as const) {
        const errors: string[] = [];
        const output: string[] = [];
        const code = await run(["serve", "--vault", vault, "--state-dir", state], {
          out: (line) => output.push(line),
          err: (line) => errors.push(line),
        });
        expect(code).toBe(1);
        expect(errors.join("\n")).toContain(reason);
        expect(output).toEqual([]);
        expect(existsSync(fromEnv)).toBe(false);
        expect(existsSync(path.join(vault, "state"))).toBe(false);
        expect(existsSync(path.join(vault, ".huhu"))).toBe(false);
      }
    } finally {
      vi.unstubAllEnvs();
    }
  },
);
