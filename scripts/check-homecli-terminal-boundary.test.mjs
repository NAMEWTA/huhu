import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { checkHomecliTerminalBoundary } from "./check-homecli-terminal-boundary.mjs";

function repository(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-terminal-boundary-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return checkHomecliTerminalBoundary(root);
}

test("拒绝打包链、HomeCLI 源码和依赖重新引入独立 PTY", (t) => {
  assert.deepEqual(
    repository(t, {
      "native/agent-pty/main.go": "package main",
      "plugins/homecli/src/engine/native-pty.ts": "export class NativePtyBroker {}",
      "plugins/homecli/src/engine/console.ts": "CreatePseudoConsole()",
      "plugins/homecli/package.json": '{"dependencies":{"@scope/node-pty-prebuilt":"1"}}',
      "apps/desktop/scripts/before-pack.cjs": "copy('protected-launch-helper.cjs')",
      ".github/workflows/desktop.yml": "env: {HUHU_AGENT_PTY_HOST: helper}",
    }),
    [
      ".github/workflows/desktop.yml:1 HUHU_AGENT_PTY_HOST",
      "apps/desktop/scripts/before-pack.cjs:1 protected-launch-helper",
      "native/agent-pty",
      "plugins/homecli/package.json: @scope/node-pty-prebuilt",
      "plugins/homecli/src/engine/console.ts:1 CreatePseudoConsole",
      "plugins/homecli/src/engine/native-pty.ts",
      "plugins/homecli/src/engine/native-pty.ts:1 NativePtyBroker",
    ],
  );
});

test("保留受控派遣、SSH、Vault 及历史资料的边界", (t) => {
  assert.deepEqual(
    repository(t, {
      "apps/desktop/package.json": '{"dependencies":{"koffi":"1"}}',
      "packages/vault/src/native.ts": 'import koffi from "koffi"',
      "plugins/ssh/package.json": '{"dependencies":{"ssh2":"1"}}',
      "plugins/homecli/src/engine/codex-dispatch-helper.cjs": "process.exitCode = 0",
      ".agents/skills-hub/dev/archive/history.md": "native/agent-pty",
    }),
    [],
  );
});
