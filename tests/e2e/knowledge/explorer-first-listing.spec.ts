import { expect, test } from "@playwright/test";
import { cpSync, existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Node, SourceFile } from "typescript";
import {
  loadRendererManifest,
  RENDERER_MANIFEST,
  rendererAssetFile,
  rendererDigest,
} from "../../../packages/contracts/src/renderer-assets.js";
import { openApp, rmTree, root } from "../helpers/launch.js";
import { engineReady } from "./session-slow-bridge.js";

type ProbeWindow = Window & {
  firstListingProbe: {
    ready?: () => void;
    refresh: number;
    createReturned?: boolean;
    closeStarted?: boolean;
    closeGate: PromiseWithResolvers<void>;
    rootPaths?: string[];
    firstRootResponse?: string[];
  };
};

/** Locate the real emitted modules, then edit only the selected expressions in the disposable copy.
 * All identifiers come from the current syntax tree. No minifier-specific spelling or chunk names. */
async function instrument(appRoot: string) {
  const { default: ts } = await import("typescript");
  const renderer = path.join(appRoot, "out/renderer");
  const manifest = loadRendererManifest(renderer, "desktop");
  const report = path.join(appRoot, "out/renderer-graph/renderer-graph.json");
  const { graph } = JSON.parse(readFileSync(report, "utf8")) as { graph: Record<string, { modules: string[] }> };
  function one<T extends Node>(
    scope: Node,
    guard: (node: Node) => node is T,
    matches: (node: T) => boolean,
    what: string,
  ) {
    const found: T[] = [];
    function visit(node: Node) {
      if (guard(node) && matches(node)) found.push(node);
      ts.forEachChild(node, visit);
    }
    visit(scope);
    expect(found.length, `唯一探针位置 ${what}`).toBe(1);
    return found[0]!;
  }
  function edit(source: string, locate: (file: SourceFile) => [Node, string]) {
    const owners = Object.keys(graph).filter(
      (name) => manifest.files[name] && /\.m?js$/u.test(name) && graph[name]!.modules.includes(source),
    );
    expect(owners, source).toHaveLength(1);
    const name = owners[0]!;
    const meta = manifest.files[name]!;
    const target = rendererAssetFile(renderer, name, meta);
    const text = readFileSync(target, "utf8");
    expect(rendererDigest(Buffer.from(text)), name).toBe(meta.sha256);
    const [node, replacement] = locate(ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS));
    const changed = Buffer.from(text.slice(0, node.getStart()) + replacement + text.slice(node.end));
    writeFileSync(target, changed);
    meta.size = changed.length;
    meta.sha256 = rendererDigest(changed);
  }
  const probe = "globalThis.firstListingProbe";
  const notes = "plugins/notes/src/ui/";
  const host = "packages/editor/src/host/";
  // Keep the genuine catalog activation. Only the first ready render waits for a React state update.
  edit(host + "explorer.tsx", (file) => {
    const explorer = one(
      file,
      ts.isFunctionDeclaration,
      (fn) => !!fn.parameters[0]?.getText().includes("refreshToken"),
      "OkExplorer",
    );
    const hook = one(
      explorer,
      ts.isCallExpression,
      (call) =>
        call.arguments[0]?.kind === ts.SyntaxKind.NullKeyword && call.expression.getText().includes(".useState"),
      "useState",
    );
    const language = one(
      explorer,
      ts.isVariableDeclaration,
      (decl) =>
        ts.isObjectBindingPattern(decl.name) && decl.name.elements.some((e) => e.propertyName?.getText() === "ready"),
      "useEditorLanguage",
    ).initializer!;
    return [
      language,
      `((language, [released, release]) => {
        if (language.ready) ${probe}.ready = () => release(true);
        return { ...language, ready: language.ready && released };
      })(${language.getText()}, ${hook.expression.getText()}(false))`,
    ];
  });
  // A successful notes.create is still inside the original vault guard. Queue the two updates
  // from the same continuation, with no Playwright round trip between release and setDialog.
  edit(notes + "notes-dialog-actions.ts", (file) => {
    const create = one(
      file,
      ts.isPropertyAssignment,
      (prop) => prop.name.getText() === "onCreateNote" && prop.initializer.getText().includes("notes.create"),
      "onCreateNote",
    );
    const close = one(
      create,
      ts.isCallExpression,
      (call) => call.arguments.length === 1 && call.arguments[0]?.kind === ts.SyntaxKind.NullKeyword,
      "setDialog(null)",
    );
    return [
      close,
      `(${probe}.createReturned = true, await ${probe}.closeGate.promise,
        ${probe}.closeStarted = true, ${probe}.ready(), ${close.getText()})`,
    ];
  });
  // Force onHide to change identity in this commit, even without a coincident query update.
  edit(notes + "explorer/useResourceTree.ts", (file) => {
    const hide = one(file, ts.isPropertyAssignment, (prop) => prop.name.getText() === "onHide", "onHide");
    const parent = ts.findAncestor(hide, ts.isFunctionDeclaration)!;
    const init = one(
      parent,
      ts.isVariableDeclaration,
      (decl) =>
        decl.name.getText() === hide.initializer.getText() && !!decl.initializer?.getText().includes(".useCallback"),
      "onHide useCallback",
    ).initializer!;
    const deps = ts.isCallExpression(init) && init.arguments[1];
    if (!deps || !ts.isArrayLiteralExpression(deps)) throw Error("缺少 onHide 依赖");
    return [deps, `[...${deps.getText()}, ${probe}.closeStarted]`];
  });
  // Structural writes now invalidate individual directories. The refresh token is for display rules.
  edit(notes + "explorer/filesDeps.ts", (file) => {
    const invalidate = one(
      file,
      ts.isMethodDeclaration,
      (method) => method.name.getText() === "invalidateDirectories",
      "invalidateDirectories",
    );
    const [paths, active] = invalidate.parameters.map((param) => param.name.getText());
    const affected = one(invalidate, ts.isReturnStatement, () => true, "changedDirectories").expression!;
    return [
      affected,
      `((affected, paths, active) => {
        if (active && affected("") && (!paths.length || paths.includes("") || paths.includes("首次列举.md"))) {
          ${probe}.refresh++;
        }
        return affected;
      })(${affected.getText()}, ${paths}, ${active})`,
    ];
  });
  edit(notes + "explorer/useResourceTree.ts", (file) => {
    const listed = one(file, ts.isPropertyAssignment, (prop) => prop.name.getText() === "onListed", "onListed");
    return [
      listed.initializer,
      `(publish => (dir, state) => {
        if (dir === "") ${probe}.rootPaths = state.entries.map(entry => entry.path);
        return publish(dir, state);
      })(${listed.initializer.getText()})`,
    ];
  });
  // Observe dispatch after the real route (including any empty fallback) has been selected.
  edit(host + "host-fetch.ts", (file) => {
    const url = one(
      file,
      ts.isVariableDeclaration,
      (decl) =>
        !!decl.initializer &&
        ts.isNewExpression(decl.initializer) &&
        decl.initializer.getText().includes("http://huhu.local"),
      "host URL",
    );
    const dispatch = ts.findAncestor(url, ts.isFunctionDeclaration)!;
    const result = one(
      dispatch,
      ts.isCallExpression,
      (call) => call.arguments[0]?.getText() === "200" && call.arguments.length === 2,
      "host response",
    ).arguments[1]!;
    return [
      result,
      `((url, result) => {
        if (${probe} && url.pathname === "/api/documents" && url.searchParams.get("showAll") === "true" &&
            !url.searchParams.get("dir") && Array.isArray(result?.documents)) {
          ${probe}.firstRootResponse ??= result.documents.map(entry => entry.docName ?? entry.path);
        }
        return result;
      })(${url.name.getText()}, ${result.getText()})`,
    ];
  });
  writeFileSync(path.join(renderer, RENDERER_MANIFEST), JSON.stringify(manifest));
}

test("首次挂载与新建完成同批时，真实根目录列举和树都显示新笔记", async () => {
  const appRoot = mkdtempSync(path.join(tmpdir(), "huhu-listing-"));
  try {
    cpSync(path.join(root, "package.json"), path.join(appRoot, "package.json"));
    cpSync(path.join(root, "out"), path.join(appRoot, "out"), { recursive: true });
    for (const dir of ["node_modules", "resources"]) {
      const source = path.join(root, dir);
      if (existsSync(source)) symlinkSync(source, path.join(appRoot, dir), "junction");
    }
    await instrument(appRoot);
    const { page, vault, close } = await openApp({}, undefined, appRoot);
    try {
      await engineReady(page);
      await page.evaluate(() => {
        (window as unknown as ProbeWindow).firstListingProbe = { closeGate: Promise.withResolvers<void>(), refresh: 0 };
      });
      await page.getByTestId("rail-module-notes").press("Enter");
      await expect
        .poll(() => page.evaluate(() => typeof (window as unknown as ProbeWindow).firstListingProbe.ready))
        .toBe("function");
      await expect(page.getByTestId("ok-explorer")).toHaveCount(0);
      const create = page
        .getByTestId("notes-module")
        .getByRole("group", { name: "新建与导入" })
        .getByRole("button", { name: "从模板新建", exact: true });
      await expect(create).toBeEnabled();
      await create.press("Enter");
      const dialog = page.getByTestId("new-note-dialog");
      await dialog.getByLabel("文件名").fill("首次列举");
      const beforeCreate = await page.evaluate(() => (window as unknown as ProbeWindow).firstListingProbe.refresh);
      await page.keyboard.press("Enter");
      await expect
        .poll(() =>
          page.evaluate((before) => {
            const probe = (window as unknown as ProbeWindow).firstListingProbe;
            return probe.createReturned === true && probe.refresh > before;
          }, beforeCreate),
        )
        .toBe(true);
      expect(existsSync(path.join(vault, "首次列举.md"))).toBe(true);
      await expect(dialog).toBeVisible();
      await expect(page.getByTestId("ok-explorer")).toHaveCount(0);
      await page.evaluate(() => {
        const probe = (window as unknown as ProbeWindow).firstListingProbe;
        if (probe.firstRootResponse || probe.rootPaths) throw Error("首次挂载前已列举根目录");
        probe.closeGate.resolve();
      });
      await expect(dialog).toBeHidden();
      await expect(page.getByTestId("document-tab").filter({ hasText: "首次列举" })).toBeVisible();

      const row = page.getByTestId("notes-resource-tree").locator('[data-item-path="首次列举.md"]');
      await expect
        .poll(async () => ({
          ...(await page.evaluate(() => {
            const { firstRootResponse, rootPaths } = (window as unknown as ProbeWindow).firstListingProbe;
            return { firstRootResponse, rootPaths };
          })),
          row: await row.isVisible(),
        }))
        .toEqual({
          firstRootResponse: expect.arrayContaining(["首次列举"]),
          rootPaths: expect.arrayContaining(["首次列举.md"]),
          row: true,
        });
    } finally {
      await close();
    }
  } finally {
    rmTree(appRoot);
  }
});
