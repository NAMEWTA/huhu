import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, test } from "vitest";
import { emittedOwnershipChunks } from "./fixtures/vite-ownership-output.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const app = path.join(root, "src/vendor/open-knowledge/app/src");
const notes = path.resolve(root, "../../plugins/notes/src/ui/comments");
const manifest = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
  exports: Record<string, { default: string; types: string }>;
};
const runtime = (key: string) => path.resolve(root, manifest.exports[key]!.default);
const inputs = {
  rich: runtime("./rich"),
  inspector: path.join(notes, "CommentsHost.tsx"),
  tree: runtime("./ok-explorer"),
  selection: path.join(app, "comments/CommentSelectionAffordance.tsx"),
};
const fileTree = path.join(app, "components/FileTree.tsx");
const externalGate = path.join(app, "components/handoff/ExternalHandoffGate.tsx");
const panel = [
  "comments/CommentsPanel.tsx",
  "comments/CommentListPanel.tsx",
  "comments/ThreadCard.tsx",
  "comments/CommentSendFooter.tsx",
  "comments/use-comment-delivery.ts",
  "components/handoff/useHandoffDispatch.ts",
  "components/handoff/AgentSplitButton.tsx",
  "components/handoff/OpenInAgentMenuItem.tsx",
].map((file) => path.join(app, file));
const normalize = (file: string) => file.replaceAll("\\", "/").replace(/\.[jt]sx?$/, "");
const composer = [
  "editor/ComposerMentionInput.tsx",
  "editor/composer-mention/composer-mention.ts",
  "editor/composer-mention/composer-slash-command.ts",
  "editor/composer-mention/ComposerMentionMenu.tsx",
  "editor/composer-mention/ComposerSlashMenu.tsx",
].map((file) => path.join(app, file));
const owners = [
  ...Object.values(inputs),
  fileTree,
  externalGate,
  path.join(notes, "CommentsPanelSurface.tsx"),
  path.join(root, "src/rich/comments.tsx"),
  ...panel,
  ...composer,
];
if (manifest.exports["./comments-panel"]) owners.push(runtime("./comments-panel"));
const files = new Map(owners.map((file) => [normalize(file), file]));

// Follow the file tree and comment send-footer chains from the production
// package exports. Other features and third-party runtime code stay external.
function resolveOwner(id: string, importer?: string) {
  if (id === "@huhu/editor/rich" || id === "@huhu/editor/comments-panel") {
    return runtime(id.replace("@huhu/editor", "."));
  }
  if (id.startsWith("@/")) return files.get(normalize(path.resolve(app, id.slice(2))));
  if (importer && id.startsWith(".")) return files.get(normalize(path.resolve(path.dirname(importer), id)));
  return files.get(normalize(id));
}

test("普通正文保留批注桥接，详情批注页首次打开才加载面板、线程卡和发送菜单", async () => {
  const result = await build({
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    plugins: [{ name: "comments-panel-owners", enforce: "pre", resolveId: resolveOwner }],
    build: {
      write: false,
      minify: false,
      modulePreload: false,
      reportCompressedSize: false,
      rolldownOptions: {
        input: inputs,
        preserveEntrySignatures: "strict",
        external: (id, importer) => !resolveOwner(id, importer),
        output: { format: "esm", entryFileNames: "[name].js" },
      },
    },
  });
  const chunks = new Map(emittedOwnershipChunks(result).map((chunk) => [chunk.fileName, chunk]));
  function closure(entry: keyof typeof inputs, dynamic: boolean) {
    const seen = new Set<string>();
    const modules = new Set<string>();
    const pending = [entry + ".js"];
    while (pending.length) {
      const file = pending.pop()!;
      const chunk = chunks.get(file);
      if (!chunk || seen.has(file)) continue;
      seen.add(file);
      for (const id of Object.keys(chunk.modules)) modules.add(normalize(id));
      pending.push(...chunk.imports);
      if (dynamic) pending.push(...chunk.dynamicImports);
    }
    expect(modules.has(normalize(inputs[entry]))).toBe(true);
    return modules;
  }
  const rich = closure("rich", false);
  const closed = closure("inspector", false);
  const opened = closure("inspector", true);
  const tree = closure("tree", true);
  const selection = closure("selection", false);
  for (const surface of [selection, opened]) {
    expect(surface.has(normalize(path.join(app, "editor/ComposerMentionInput.tsx")))).toBe(true);
    expect(surface.has(normalize(path.join(app, "editor/composer-mention/ComposerMentionMenu.tsx")))).toBe(true);
  }
  // A partial module is expected: the command atom is part of the document
  // schema. Inspect emitted code so a retained menu in that module fails too.
  const code = Array.from(chunks.values(), (chunk) => chunk.code).join("\n");
  expect(code).toContain("data-composer-command");
  expect(code).toContain("composer-mention-option-");
  expect(code).not.toContain("composer-slash-menu");
  expect(code).not.toContain("composer-slash-ghost");
  expect(tree.has(normalize(fileTree))).toBe(true);
  expect(tree.has(normalize(externalGate))).toBe(false);
  expect(chunks.get("rich.js")?.exports).toEqual(
    expect.arrayContaining(["startComment", "onCommentPosted", "onCommentThreadOpened", "useCommentsReadOnlySync"]),
  );
  for (const file of panel.map(normalize)) {
    expect(opened.has(file), file).toBe(true);
    expect(closed.has(file), file).toBe(false);
    expect(rich.has(file), file).toBe(false);
    expect(tree.has(file), file).toBe(false);
  }
  expect(chunks.get("rich.js")?.exports).not.toContain("CommentsPanelHost");
  expect(opened.has(normalize(runtime("./comments-panel")))).toBe(true);
});
