import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** 派遣候选要求本机有可无头运行的 CLI。用 PATH 最前面的假 codex 让结果不依赖运行器装了什么，返回恢复函数。 */
export const withFakeCodex = (): (() => void) => {
  const bin = mkdtempSync(path.join(tmpdir(), "huhu-test-provider-"));
  if (process.platform === "win32") writeFileSync(path.join(bin, "codex.cmd"), "@echo codex-cli 0.0.0\r\n");
  else {
    writeFileSync(path.join(bin, "codex"), "#!/bin/sh\necho codex-cli 0.0.0\n");
    chmodSync(path.join(bin, "codex"), 0o755);
  }
  const previous = process.env["PATH"];
  process.env["PATH"] = [bin, previous].filter(Boolean).join(path.delimiter);
  return () => {
    if (previous === undefined) delete process.env["PATH"];
    else process.env["PATH"] = previous;
    rmSync(bin, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  };
};
