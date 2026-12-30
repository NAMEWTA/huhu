import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { checkUiAuthors, readAuthorSources } from "./check-ui-authors.mjs";

const desktop = "apps/desktop/src/renderer/main.tsx";
const web = "apps/web/src/main.tsx";
const ok = "packages/editor/src/vendor/open-knowledge";
const orca = "plugins/notes/src/vendor/orca/pdf";
const generatedStyles = "packages/editor/src/ok/ok-globals.css";
const generatedCode = "packages/editor/src/ok/ok-codemirror.css";
const generatedMedia = "packages/editor/src/ok/ok-media.css";
const sourceEditor = `${ok}/app/src/editor/SourceEditor.tsx`;

function sandbox(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-ui-author-vendor-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (file, source) => {
    const destination = path.join(root, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, source);
  };
  const register = (manifest, directory, rows) => {
    const files = rows.map(({ target, method = "copy", upstream = "upstream/" + target }) => {
      const bytes = readFileSync(path.join(root, directory, target));
      const blob = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
      return {
        target,
        method,
        upstream,
        blob: upstream ? blob : null,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    });
    write(`docs/upstream/ok-parity/${manifest}`, JSON.stringify({ upstreamCommit: "a".repeat(40), files }));
  };
  return { root, write, register };
}

test("逐文件核对 OK 与 ORCA 来源，继续扫描专业文件引用的普通控件", (t) => {
  const { root, write, register } = sandbox(t);
  const localVendor = `${ok}/app/src/LocalAction.tsx`;
  const registeredLocal = `${ok}/app/src/LocalPatch.tsx`;
  const changedVendor = `${ok}/app/src/Changed.tsx`;
  const orcaNeighbor = "plugins/notes/src/vendor/orca/OtherAction.tsx";
  const toolbar = "plugins/notes/src/ui/ViewerToolbar.tsx";
  const editorToolbar = "packages/editor/src/rich/LocalToolbar.tsx";
  const approvedOk = `${ok}/app/src/Editor.tsx`;
  const approvedOrca = `${orca}/Painter.tsx`;
  write(
    "packages/editor/tsconfig.vendor.json",
    JSON.stringify({ compilerOptions: { paths: { "@/*": ["src/vendor/open-knowledge/app/src/*"] } } }),
  );
  write(desktop, 'import "@/Editor";\n');
  write(web, `import "../../../${approvedOrca}";\n`);
  write(
    approvedOk,
    [
      'import "@/LocalAction";',
      'export * from "./LocalPatch.js";',
      'export const later = () => import("./Changed.js");',
      'export * from "../../../../rich/LocalToolbar.js";',
      'export const Editor = () => <button type="button">文档内选择行</button>;',
    ].join("\n"),
  );
  write(
    approvedOrca,
    [
      'import "../OtherAction.js";',
      'export * from "../../../ui/ViewerToolbar.js";',
      'export const Page = () => <svg><path fill="#ab1234" /></svg>;',
    ].join("\n"),
  );
  write(localVendor, "export const Action = () => <button>新增动作</button>;");
  write(registeredLocal, "export const Action = () => <button>本地动作</button>;");
  write(changedVendor, "export const value = true;\n");
  write(orcaNeighbor, "export const Action = () => <button>业务动作</button>;");
  write(editorToolbar, 'export const Toolbar = () => <div role="toolbar"><button>业务动作</button></div>;');
  write(
    toolbar,
    [
      'import { Button } from "@huhu/ui/controls";',
      'export const Shared = () => <div role="toolbar"><Button>共享操作</Button></div>;',
      'export const Local = () => <div role="toolbar"><button>业务动作</button></div>;',
    ].join("\n"),
  );
  register("vendor-replay.json", ok, [
    { target: "app/src/Editor.tsx" },
    { target: "app/src/LocalPatch.tsx", method: "local", upstream: null },
    { target: "app/src/Changed.tsx", method: "patch" },
  ]);
  register("orca-replay.json", orca, [{ target: "Painter.tsx", method: "patch" }]);
  write(
    changedVendor,
    "export const value = true;\nexport const Action = () => <button>补进已登记文件的动作</button>;\n",
  );

  const { sources } = readAuthorSources(root);
  for (const file of [approvedOk, approvedOrca, localVendor, editorToolbar, toolbar])
    assert.ok(sources.has(file), file);
  const diagnostics = checkUiAuthors(root);
  const key = ({ file, line }) => `${file}:${line}`;
  assert.deepEqual(
    diagnostics.map(key).sort(),
    [
      `${localVendor}:1`,
      `${registeredLocal}:1`,
      `${changedVendor}:2`,
      `${orcaNeighbor}:1`,
      `${toolbar}:3`,
      `${editorToolbar}:1`,
    ].sort(),
  );
  for (const { column, boundary, alternative } of diagnostics) {
    assert.ok(Number.isInteger(column) && column > 0);
    assert.equal(boundary, "native-button");
    assert.equal(alternative, "@huhu/ui/controls Button");
  }
});

test("OK 生成样式须与现有生成器一致，生成入口的本地依赖仍受检", (t) => {
  const { root, write, register } = sandbox(t);
  const imported = `${ok}/app/src/cmd-f.css`;
  const source = [
    '@import "tailwindcss";',
    '@import "tw-animate-css";',
    '@import "shadcn/tailwind.css";',
    '@import "./cmd-f.css";',
    "@layer base { .editor-page { color: #445566; } }",
  ].join("\n");
  write(`${ok}/app/src/globals.css`, source);
  write(imported, ".local-drawing { color: #abcdef; }\n");
  register("vendor-replay.json", ok, [{ target: "app/src/globals.css" }]);
  write(sourceEditor, 'import "../cmd-f.css";');
  write(desktop, `import "../../../../${generatedStyles}"; import "../../../../${sourceEditor}";`);
  const generator = path.join(root, "scripts/ok-css-build.mjs");
  mkdirSync(path.dirname(generator));
  copyFileSync(new URL("./ok-css-build.mjs", import.meta.url), generator);
  const result = spawnSync(process.execPath, [generator], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);

  const run = () => checkUiAuthors(root, [desktop]);
  assert.deepEqual(run(), [
    { file: imported, line: 1, column: 18, boundary: "literal-color", alternative: "核心组件具名变体" },
  ]);
  const generated = readFileSync(path.join(root, generatedStyles), "utf8");
  assert.ok(!generated.includes("cmd-f.css"), "source search styles must not be global");
  const added = "\n.hu-btn { color: #102030; }\n";
  write(generatedStyles, generated + added);
  assert.ok(
    run().some(
      ({ file, line, column, boundary, alternative }) =>
        file === generatedStyles &&
        line === generated.split("\n").length + 1 &&
        column === 11 &&
        boundary === "shared-control-override" &&
        alternative === "@huhu/ui/controls Button",
    ),
  );
});

test("仓库的固定 OK 样式与生成样式都符合例外资格", (t) => {
  const { root, write } = sandbox(t);
  const manifest = "docs/upstream/ok-parity/vendor-replay.json";
  const source = "app/src/globals.css";
  const imported = "app/src/cmd-f.css";
  const fromRepo = (file) => readFileSync(new URL(`../${file}`, import.meta.url));
  const ledger = JSON.parse(fromRepo(manifest));
  const files = ledger.files.filter(({ target }) => target === source || target === imported);
  assert.equal(files.length, 2);
  write(manifest, JSON.stringify({ upstreamCommit: ledger.upstreamCommit, files }));
  for (const file of [`${ok}/${source}`, `${ok}/${imported}`, generatedStyles, generatedCode, generatedMedia])
    write(file, fromRepo(file));
  write(sourceEditor, 'import "../cmd-f.css";');
  write(desktop, `import "../../../../${generatedCode}"; import "../../../../${generatedMedia}"; import "../../../../${sourceEditor}";`);

  const { professional } = readAuthorSources(root, [desktop]);
  assert.deepEqual([...professional].sort(), [generatedStyles, generatedCode,generatedMedia, `${ok}/${imported}`].sort());
  assert.deepEqual(checkUiAuthors(root, [desktop]), []);

  write(generatedMedia,fromRepo(generatedMedia)+"\n.hu-btn { color: #102030; }\n");
  assert.ok(!readAuthorSources(root,[desktop]).professional.has(generatedMedia));
  assert.ok(checkUiAuthors(root,[desktop]).some(issue=>issue.file===generatedMedia));
  write(generatedCode, fromRepo(generatedCode) + "\n.hu-btn { color: #102030; }\n");
  assert.ok(!readAuthorSources(root, [desktop]).professional.has(generatedCode));
  assert.ok(checkUiAuthors(root, [desktop]).some((issue) => issue.file === generatedCode));
});

test("an editor style reference is an author dependency, even without emitting the referenced sheet", (t) => {
  const { root, write } = sandbox(t);
  const owner = `${ok}/app/src/editor/SourceEditor.tsx`;
  const sheet = `${ok}/app/src/cmd-f.css`;
  const unsafe = `${ok}/app/src/unsafe-reference.css`;
  write(owner, 'import "../cmd-f.css";');
  write(sheet, '@reference "./unsafe-reference.css";');
  write(unsafe, ".local-drawing { color: #abcdef; }\n");
  write(desktop, `import "../../../../${owner}";`);
  assert.deepEqual(checkUiAuthors(root, [desktop]), [
    { file: unsafe, line: 1, column: 18, boundary: "literal-color", alternative: "核心组件具名变体" },
  ]);
});
