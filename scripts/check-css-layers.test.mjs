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

function check(files, target = checker) {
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
    const result = spawnSync(process.execPath, [target], { cwd: root, env, encoding: "utf8" });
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

test("Mail 的本地样式分片共享重复选择器预算，不合并其他插件的同名选择器", () => {
  const target = fileURLToPath(new URL("./check-css-duplicates.mjs", import.meta.url));
  const mail = "plugins/mail/src/ui/";
  const rule = (name) => order + `@layer modules { .fixture-${name} { display: block; } }\n`;
  const files = {
    [uiEntry]: order,
    "packages/workbench/src/shell/shell.css": order,
    "scripts/css-duplicates-baseline.json": JSON.stringify({ duplicates: {} }),
    [mail + "mail.css"]: order + '@import "./mail-first.css";\n@import "./mail-last.css";\n',
    [mail + "mail-first.css"]: rule("row"),
    [mail + "mail-last.css"]: rule("other"),
    "plugins/example/src/ui/example.css": rule("row"),
  };
  const separate = check(files, target);
  assert.equal(separate.code, 0, separate.diagnostic);
  const duplicate = check({ ...files, [mail + "mail-last.css"]: rule("row") }, target);
  assert.equal(duplicate.code, 1, duplicate.diagnostic);
  assert.match(duplicate.diagnostic, /plugins\/mail\/src\/ui\/mail\.css：选择器 \.fixture-row 重复 2 次/);
});

test("Mail and Tasks retain separate synchronous duplicate budgets when both are loaded", () => {
  const target = fileURLToPath(new URL("./check-css-duplicates.mjs", import.meta.url));
  const files = {
    [uiEntry]: order,
    "packages/workbench/src/shell/shell.css": order,
    "scripts/css-duplicates-baseline.json": JSON.stringify({ duplicates: {} }),
  };
  const leaf = (selector) => order + `@layer modules { .${selector} { display: block; } }\n`;
  for (const plugin of ["mail", "tasks"]) {
    const folder = `plugins/${plugin}/src/ui/`;
    files[folder + plugin + ".css"] = order + '@import "./first.css";\n@import "./second.css";\n';
    files[folder + "first.css"] = leaf("shared-row");
    files[folder + "second.css"] = leaf("independent-row");
    // Neither the other plugin nor an unimported stylesheet shares this budget.
    files[folder + "unimported.css"] = leaf("shared-row");
  }
  const separate = check(files, target);
  assert.equal(separate.code, 0, separate.diagnostic);
  const duplicate = check(
    {
      ...files,
      "plugins/mail/src/ui/second.css": leaf("shared-row"),
      "plugins/tasks/src/ui/second.css": leaf("shared-row"),
    },
    target,
  );
  assert.equal(duplicate.code, 1, duplicate.diagnostic);
  assert.ok(duplicate.diagnostic.includes("plugins/mail/src/ui/mail.css：选择器 .shared-row 重复 2 次"));
  assert.ok(duplicate.diagnostic.includes("plugins/tasks/src/ui/tasks.css：选择器 .shared-row 重复 2 次"));
  assert.ok(duplicate.diagnostic.includes("2 处新增重复"));
});
