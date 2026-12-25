import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const checker = fileURLToPath(new URL("./check-css-layers.mjs", import.meta.url));
const order = "@layer theme, tokens, base, vendor, components, shell, modules;\n";
const uiEntry = "packages/ui/src/styles/index.css";
const component = "packages/ui/src/styles/components/child.css";
const importComponent = order + '@import "./components/child.css";\n';
const layer = (name) => `@layer ${name} { .sample { display: block; } }\n`;

function check(files) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-css-layers-"));
  try {
    const env = { ...process.env };
    for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY"]) {
      delete env[name];
    }
    const init = spawnSync("git", ["init", "-q"], { cwd: root, env, encoding: "utf8" });
    assert.equal(init.status, 0, init.stderr);
    for (const [name, css] of Object.entries(files)) {
      const file = path.join(root, name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, css);
    }
    const result = spawnSync(process.execPath, [checker], { cwd: root, env, encoding: "utf8" });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    return { code: result.status, diagnostic: result.stderr + result.stdout };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("same-owner standalone sheet with complete order and explicit components layer is legal", () => {
  const result = check({ [uiEntry]: importComponent, [component]: order + layer("components") });
  assert.equal(result.code, 0, result.diagnostic);
});

test("workbench preserves its existing shell and components blocks without nesting another layer", () => {
  const entry = "packages/workbench/src/shell/shell.css";
  const target = "packages/workbench/src/launch/workbench-tour.css";
  const result = check({
    [entry]: order + '@import "../launch/workbench-tour.css";\n',
    [target]: order + layer("shell") + layer("components"),
  });
  assert.equal(result.code, 0, result.diagnostic);
});

test("a plugin may import its own actually self-layered module sheet", () => {
  const result = check({
    "plugins/example/src/ui/entry.css": order + '@import "./part.css";\n',
    "plugins/example/src/ui/part.css": order + layer("modules"),
  });
  assert.equal(result.code, 0, result.diagnostic);
});

test("an existing explicit layer import still admits a bare local sheet", () => {
  const result = check({
    [uiEntry]: order + '@import "./components/child.css" layer(components);\n',
    [component]: ".sample { display: block; }\n",
  });
  assert.equal(result.code, 0, result.diagnostic);
});

for (const [name, body] of [
  ["bare declaration", ".sample { display: block; }\n"],
  ["declaration with no layer block", order],
  ["mixed bare and layered rules", order + layer("components") + ".other { display: block; }\n"],
  ["unknown layer", order + layer("other")],
  ["wrong owner layer", order + layer("shell")],
  ["missing complete layer order", layer("components")],
]) {
  test("direct import rejects " + name, () => {
    const result = check({ [uiEntry]: importComponent, [component]: body });
    assert.equal(result.code, 1, result.diagnostic);
    assert.match(result.diagnostic, /packages\/ui\/src\/styles\/index\.css:2/);
  });
}

test("a sheet loaded elsewhere through layer() cannot also take the standalone exception", () => {
  const result = check({
    [uiEntry]: importComponent,
    [component]: order + layer("components"),
    "packages/ui/src/styles/other.css": order + '@import "./components/child.css" layer(components);\n',
  });
  assert.equal(result.code, 1, result.diagnostic);
  assert.match(result.diagnostic, /packages\/ui\/src\/styles\/index\.css:2/);
});

test("the exception does not recursively accept an import inside a local target", () => {
  const result = check({
    [uiEntry]: importComponent,
    [component]: order + '@import "./other.css" layer(components);\n' + layer("components"),
    "packages/ui/src/styles/components/other.css": ".sample { display: block; }\n",
  });
  assert.equal(result.code, 1, result.diagnostic);
  assert.match(result.diagnostic, /packages\/ui\/src\/styles\/index\.css:2/);
});

test("a missing or another owner's target does not receive the standalone exception", () => {
  const missing = check({ [uiEntry]: importComponent });
  assert.equal(missing.code, 1, missing.diagnostic);
  assert.match(missing.diagnostic, /packages\/ui\/src\/styles\/index\.css:2/);
  const foreign = check({
    "packages/workbench/src/shell/shell.css": order + '@import "../../../ui/src/styles/components/child.css";\n',
    [component]: order + layer("components"),
  });
  assert.equal(foreign.code, 1, foreign.diagnostic);
  assert.match(foreign.diagnostic, /packages\/workbench\/src\/shell\/shell\.css:2/);
});
