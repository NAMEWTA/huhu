import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

test("Notes keeps one duplicate budget across ordered base sheets, without charging optional live features", () => {
  const target = fileURLToPath(new URL("./check-css-duplicates.mjs", import.meta.url));
  const prefix = "plugins/notes/src/ui/";
  const first = order + "@layer modules { .notes-reading-pane { display: block; } }\n";
  const second = order + "@layer modules { .notes-reading-pane { color: inherit; } }\n";
  const base = {
    [uiEntry]: order,
    "packages/workbench/src/shell/shell.css": order,
    [prefix + "notes.css"]: order + '@import "./document.css";\n@import "./density.css";\n',
    [prefix + "document.css"]: first,
    [prefix + "density.css"]: second,
    [prefix + "optional.css"]: second,
    "scripts/css-duplicates-baseline.json": JSON.stringify({
      duplicates: { "plugins/notes/src/ui/notes.css|@layer modules|.notes-reading-pane": 2 },
    }),
  };
  const registered = check(base, target);
  assert.equal(registered.code, 0, registered.diagnostic);
  const added = check({ ...base, [prefix + "density.css"]: second + second.replace(order, "") }, target);
  assert.equal(added.code, 1, added.diagnostic);
  assert.ok(
    added.diagnostic.includes("plugins/notes/src/ui/notes.css：选择器 .notes-reading-pane 重复 3 次（登记 2 次）"),
  );
  assert.ok(added.diagnostic.includes("1 处新增重复"));
});

test("ordinary Notes stylesheet is a bounded ordered modules entry with the original rich-editor layer precedence", () => {
  const entry = new URL("../plugins/notes/src/ui/notes.css", import.meta.url);
  const css = readFileSync(entry, "utf8");
  assert.ok(css.split("\n").length - 1 <= 400);
  const imports = [...css.matchAll(/^@import "\.\/(notes-[a-z-]+\.css)";$/gm)].map((match) => match[1]);
  assert.equal(imports.length, new Set(imports).size);
  assert.deepEqual(imports, [
    "notes-create-and-selection.css",
    "notes-document-reading.css",
    "notes-inspector-and-comments.css",
    "notes-workspace-responsive.css",
    "notes-explorer-and-lists.css",
    "notes-document-density.css",
    "notes-toolbar-and-tree.css",
  ]);
  const archive = "notes-archive-records.css";
  assert.doesNotMatch(css, /notes-archive-records/);
  for (const name of [...imports, archive]) {
    const sheet = readFileSync(new URL(name, entry), "utf8");
    assert.ok(sheet.startsWith(order + "\n@layer modules {"));
    assert.ok(sheet.split("\n").length - 1 <= 400);
    assert.doesNotMatch(sheet, /@(?:layer vendor\b|import\b)/);
  }
  const sublayers = "@layer ok-theme, ok-base, ok-components, ok-utilities, ok-rules, ok-host;";
  assert.ok(css.indexOf(sublayers) >= 0);
  assert.ok(css.indexOf(sublayers) < css.indexOf("@layer vendor.ok-host {"));
  assert.ok(css.indexOf("@layer vendor.ok-host {") < css.lastIndexOf("@layer modules {"));
});

test("CSS classes CLI enforces project prefixes, CSS definitions and exception use independently", () => {
  const target = fileURLToPath(new URL("./check-css-classes.mjs", import.meta.url));
  const sheet = "plugins/mail/src/ui/sample.css";
  const view = "plugins/mail/src/ui/Sample.tsx";
  const exceptions = "scripts/css-class-exceptions.json";
  const base = {
    [sheet]: ".hu-shell, .mail-card, .mcp-tab, .version-link, .legacy-chip { display: block; }\n",
    [view]: '<span className="hu-shell mail-card mcp-tab version-link legacy-chip active" />',
    [exceptions]: JSON.stringify({ classes: { historical: ["legacy-chip"] } }),
    "packages/editor/src/ok/ok-globals.css": ".upstream-class { display: block; }\n",
  };
  const valid = check(base, target);
  assert.equal(valid.code, 0, valid.diagnostic);
  assert.match(valid.diagnostic, /check-css-classes：通过（项目 CSS 类 5 个；登记的历史例外 1 个）/);
  for (const [changes, expected] of [
    [{ [sheet]: base[sheet] + ".unregistered { display: block; }\n" }, sheet + ":2 类名 .unregistered 不符合前缀规则"],
    [{ [view]: '<p className="mail-missing" />' }, view + ':1 class 上下文里的 "mail-missing" 在 CSS 里没有定义'],
    [{ [view]: 'cn("mcp-missing")' }, view + ':1 class 上下文里的 "mcp-missing" 在 CSS 里没有定义'],
    [{ [view]: 'node.classList.add("hu-missing")' }, view + ':1 class 上下文里的 "hu-missing" 在 CSS 里没有定义'],
    [
      {
        [exceptions]: JSON.stringify({ classes: { historical: ["legacy-chip", "upstream-class"] } }),
      },
      "未使用的项目 CSS 前缀豁免 .upstream-class",
    ],
  ]) {
    const result = check({ ...base, ...changes }, target);
    assert.equal(result.code, 1, result.diagnostic);
    assert.match(result.diagnostic, /check-css-classes：1 处问题/);
    assert.ok(result.diagnostic.includes(expected), result.diagnostic);
  }
});

test("CSS ownership CLI rejects a foreign private selector and a monolithic shared sheet", () => {
  const target = fileURLToPath(new URL("./check-css-ownership.mjs", import.meta.url));
  const base = {
    "plugins/mail/src/ui/mail.css": ".mail-private { display: block; }\n",
    "plugins/mail/src/ui/Card.tsx": '<p className="mail-private hu-common" />',
    "plugins/tasks/src/ui/Card.tsx": '<p className="hu-common" />',
    [component]: ".hu-common { display: block; }\n",
  };
  const valid = check(base, target);
  assert.equal(valid.code, 0, valid.diagnostic);
  assert.match(valid.diagnostic, /check-css-ownership：通过/);
  const foreign = check({ ...base, "plugins/tasks/src/ui/Card.tsx": '<p className="mail-private" />' }, target);
  assert.equal(foreign.code, 1, foreign.diagnostic);
  assert.match(foreign.diagnostic, /类 \.mail-private 定义在 mail 的样式里，却被 tasks 使用/);
  const legacy = check({ ...base, "packages/ui/src/styles/shared.css": ".hu-common {}" }, target);
  assert.equal(legacy.code, 1, legacy.diagnostic);
  assert.match(legacy.diagnostic, /packages\/ui\/src\/styles\/shared\.css 不应存在/);
});
