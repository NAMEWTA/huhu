import { markdownFileBody, restoreMarkdownFileEnvelope } from "../src/host/markdown-file-envelope";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { JSONContent } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";
import { ySyncPluginKey, yXmlFragmentToProseMirrorRootNode } from "@tiptap/y-tiptap";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import * as Y from "yjs";
import { okAliases } from "../build/aliases.mjs";

const fixtureRoots = [
  new URL("../src/vendor/open-knowledge/core/src/markdown/fixtures/", import.meta.url),
  new URL("./fixtures/golden/huhu/", import.meta.url),
];
const largeThreshold = 256 * 1024;
const samples: { name: string; bytes: Buffer }[] = [];
const markdownKeys = ["markdown", "input", "source", "blockForm", "inlineForm"] as const;
const fixtureId = (relativePath: string, separator: string = path.sep) =>
  relativePath.split(separator).join(path.posix.sep);
for (const fixtureDir of fixtureRoots) {
  const root = fileURLToPath(fixtureDir);
  for (const entry of readdirSync(root, { recursive: true, encoding: "utf8" }).sort()) {
    const file = path.join(root, entry);
    const name = fixtureId(entry);
    if (entry.endsWith(".md")) samples.push({ name, bytes: readFileSync(file) });
    if (entry.endsWith(".base64")) samples.push({ name, bytes: Buffer.from(readFileSync(file, "utf8"), "base64") });
    if (!entry.endsWith(".json")) continue;
    const cases = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>[];
    for (const [index, value] of cases.entries()) {
      for (const key of markdownKeys) {
        const markdown = value[key];
        if (typeof markdown === "string")
          samples.push({ name: `${name}:${index + 1}:${key}`, bytes: Buffer.from(markdown) });
      }
    }
  }
}

const largeSamples = samples.filter(({ bytes }) => bytes.toString("utf8").length > largeThreshold);

let server: ViteDevServer;
let host: typeof import("../src/host/doc-source");
interface Provider {
  document: Y.Doc;
  on(event: "synced", callback: () => void): void;
  on(event: "authenticationFailed", callback: (error: { reason: string }) => void): void;
  readonly richReady: boolean;
  ensureRich(): Promise<void>;
  settleNow(): void;
  destroy(): void;
}

let providerModule: {
  LocalDocProvider: new (config: { name: string; lazyRich: boolean; document?: Y.Doc }) => Provider;
};
interface MarkdownRuntime {
  schema: Schema;
  mdManager: { serialize(content: JSONContent): string };
}

let markdown: MarkdownRuntime;
let core: {
  stripFrontmatter(markdown: string): { frontmatter: string; body: string };
  splitFmBoundarySlot(frontmatter: string, body: string): { slot: string };
  composeWithDerivedBody(frontmatter: string, body: string): { md: string };
  isParseEquivalentBridge(original: string, serialized: string, canonicalize: (body: string) => string): boolean;
};
let normalization: {
  normalizeBridge(markdown: string): string;
  addsBlankLines(original: string, serialized: string): boolean;
};
let createDocCanonicalizer: (manager: MarkdownRuntime["mdManager"], options: object) => (body: string) => string;
let documentHistory: (doc: Y.Doc) => Y.UndoManager;
let bridge: { replaceRawBody(document: Y.Doc, text: string): void };

beforeAll(async () => {
  const editorRoot = fileURLToPath(new URL("../", import.meta.url));
  server = await createServer({
    root: editorRoot,
    configFile: false,
    resolve: { alias: okAliases(editorRoot) },
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, watch: null, ws: false },
  });
  ({ documentHistory } = (await server.ssrLoadModule(
    "/src/vendor/open-knowledge/app/src/editor/document-history.ts",
  )) as { documentHistory: typeof documentHistory });
  host = (await server.ssrLoadModule("/src/host/doc-source.ts")) as typeof host;
  providerModule = (await server.ssrLoadModule("/src/host/hocuspocus-provider.ts")) as typeof providerModule;
  markdown = (await server.ssrLoadModule("/src/vendor/open-knowledge/server-bridge/md-manager.ts")) as typeof markdown;
  core = (await server.ssrLoadModule("/src/host/core-barrel.ts")) as typeof core;
  const watchdog = (await server.ssrLoadModule("/src/vendor/open-knowledge/server-bridge/bridge-watchdog.ts")) as {
    createDocCanonicalizer: typeof createDocCanonicalizer;
  };
  createDocCanonicalizer = watchdog.createDocCanonicalizer;
  normalization = (await server.ssrLoadModule(
    "/src/vendor/open-knowledge/core/src/bridge/normalize.ts",
  )) as typeof normalization;
  bridge = (await server.ssrLoadModule("/src/vendor/open-knowledge/server-bridge/bridge-intake.ts")) as typeof bridge;
}, 120_000);

afterAll(async () => server?.close());

async function withProvider(
  name: string,
  text: string,
  verify: (provider: Provider) => void | Promise<void>,
  // Electron 以源码模式打开超过 256 Ki 字符的笔记（NoteDocument 的 LARGE_DOC_CHARS）。
  lazyRich = text.length > largeThreshold,
): Promise<void> {
  host.setDocSource({ read: async () => text });
  const provider = new providerModule.LocalDocProvider({ name, lazyRich });
  try {
    await new Promise<void>((resolve, reject) => {
      provider.on("synced", () => resolve());
      provider.on("authenticationFailed", ({ reason }: { reason: string }) => reject(new Error(reason)));
    });
    provider.settleNow();
    await verify(provider);
  } finally {
    provider.destroy();
    host.setDocSource(null);
  }
}

test("H06 销毁 provider 时自建 Y.Doc 恰好销毁一次", async () => {
  await withProvider("owned", "本地正文", (provider) => {
    let destructionCount = 0;
    provider.document.on("destroy", () => destructionCount++);
    provider.destroy();
    provider.destroy();
    expect(destructionCount).toBe(1);
    expect(provider.document.isDestroyed).toBe(true);
  });
});

test("H06 借入的 Y.Doc 仍由调用者管理", () => {
  const document = new Y.Doc();
  try {
    const provider = new providerModule.LocalDocProvider({ name: "borrowed", document, lazyRich: true });
    provider.destroy();
    expect(document.isDestroyed).toBe(false);
    document.getText("source").insert(0, "仍可编辑");
    expect(document.getText("source").toString()).toBe("仍可编辑");
  } finally {
    document.destroy();
  }
});

test.each(samples)(
  "H01 保留源缓冲字节 $name",
  async ({ name, bytes }) => {
    await withProvider(name, bytes.toString("utf8"), (provider) => {
      expect(Buffer.from(provider.document.getText("source").toString()).equals(bytes)).toBe(true);
      if (bytes.toString("utf8").length > largeThreshold) {
        expect(provider.richReady).toBe(false);
        expect(provider.document.getXmlFragment("default").length).toBe(0);
      }
    });
  },
  90_000,
);

/** 同 OK persistence 的普通保存分支，使用 vendor 的规范化与空白行检查。 */
function markdownSemanticallyUnchanged(original: string, serialized: string): boolean {
  const { normalizeBridge, addsBlankLines } = normalization;
  return normalizeBridge(original) === normalizeBridge(serialized) && !addsBlankLines(original, serialized);
}

test("H01 语义等价接受换行格式，拒绝相同正文的标记或链接目标变化", () => {
  expect(markdownSemanticallyUnchanged("**正文**\n", "**正文**\r\n")).toBe(true);
  expect(markdownSemanticallyUnchanged("**正文**\n", "正文\n")).toBe(false);
  expect(markdownSemanticallyUnchanged("[正文](one.md)\n", "[正文](two.md)\n")).toBe(false);
});

test("OP-D03 生产保存门禁保留属性字节、链接目标和显式插入的空行", async () => {
  const { markdownSemanticallyUnchanged: unchanged } = (await server.ssrLoadModule(
    "/src/rich/markdownSemanticallyUnchanged.ts",
  )) as { markdownSemanticallyUnchanged(before: string, after: string): boolean };
  expect(unchanged("正文\r\n", "正文\n")).toBe(true);
  expect(unchanged("正文\n", "正文\n\n")).toBe(false);
  expect(unchanged("---\nzip: 007\n---\n\n正文\n", '---\nzip: "007"\n---\n\n正文\n')).toBe(false);
  expect(unchanged("[正文](one.md)\n", "[正文](two.md)\n")).toBe(false);
});

test.each(largeSamples)(
  "H01 大样本构建富文本、序列化并回读 $name",
  async ({ name, bytes }) => {
    const original = bytes.toString("utf8");
    const inspectRich = async (provider: Provider) => {
      await provider.ensureRich();
      expect(provider.richReady).toBe(true);
      const fragment = provider.document.getXmlFragment("default");
      expect(fragment.length).toBeGreaterThan(0);
      const rich = yXmlFragmentToProseMirrorRootNode(fragment, markdown.schema);
      return {
        serialized: markdown.mdManager.serialize(rich.toJSON()),
        text: rich.textContent,
        blocks: rich.childCount,
      };
    };
    let initial!: Awaited<ReturnType<typeof inspectRich>>;
    await withProvider(name, original, async (provider) => {
      initial = await inspectRich(provider);
      expect(provider.document.getText("source").toString() === original).toBe(true);
      expect(initial.serialized.length).toBeGreaterThan(0);
    });
    if (initial.serialized !== original)
      expect(markdownSemanticallyUnchanged(original, initial.serialized), name).toBe(true);
    await withProvider(name, initial.serialized, async (provider) => {
      const result = await inspectRich(provider);
      expect(result.blocks).toBe(initial.blocks);
      expect(result.text === initial.text).toBe(true);
      expect(result.serialized === initial.serialized).toBe(true);
    });
  },
  360_000,
);

// Each byte difference is tied to the observed source and raw serialized digests.
const serializationDifferences = new Map<
  string,
  { source: string; output: string; reason: string; equivalent: boolean }
>([
  [
    "gfm/examples.json:2:markdown",
    {
      source: "d9f084a5a07860cea1f9405d281ebd06c29ba2c45e5f168f7ad401f5d6e523fa",
      output: "bafa6066d5aaacc73b45b9b11338e0961d510d30ccc694a14e6647a54e91b016",
      reason: "为表格分隔行和正文行补外侧竖线",
      equivalent: true,
    },
  ],
  [
    "gfm/examples.json:4:markdown",
    {
      source: "02f3923ee599aca9a79481943dfc90282b6414218c518ff3a859522d1c0ae538",
      output: "f92d15c6770e026392df13701fcae82a2460f0b00ba7f8d21adce4f0ee76c23f",
      reason: "无效表格按普通段落转义行首竖线",
      equivalent: true,
    },
  ],
  [
    "gfm/examples.json:6:markdown",
    {
      source: "dcb52ff70876f688c97067997d19dc403afa1c1499f63000b688faa5d242640b",
      output: "73cd2a1de4b0f82ee81621d15acbe91f60abb68db2900324c2c4ac0c75c10eed",
      reason: "为最后一行表格正文补外侧竖线",
      equivalent: true,
    },
  ],
  [
    "gfm/examples.json:8:markdown",
    {
      source: "1ac5419f79283ee3aec6992efe5d7f9ed9cb081bcbaf95e6591438032d1d84c7",
      output: "27cd63a113fc7a2491eaf2246ebd0dcca659806da26d097223332a7abe316fa9",
      reason: "转义跨段且不构成删除线的波浪号",
      equivalent: true,
    },
  ],
  [
    "gfm/examples.json:18:markdown",
    {
      source: "70a33af91194f50e870279bcd2d23092772a146cdf0d8766fe1d5889b3009365",
      output: "fc1d16c8fef0d244ed45cbd175618199c7f4ba15b73313f0d4e93c4809a544d0",
      reason: "在表格与下方引用之间补空行",
      equivalent: true,
    },
  ],
  [
    "gfm/examples.json:19:markdown",
    {
      source: "1ac5419f79283ee3aec6992efe5d7f9ed9cb081bcbaf95e6591438032d1d84c7",
      output: "27cd63a113fc7a2491eaf2246ebd0dcca659806da26d097223332a7abe316fa9",
      reason: "转义跨段且不构成删除线的波浪号",
      equivalent: true,
    },
  ],
  [
    "gfm/examples.json:20:markdown",
    {
      source: "d2d5a025592216828c210c30df482836fc5540dc34a4231829262cc84d7d25fb",
      output: "b5d05174d6dfbb28946b6a280ceeff7f2bb6f78772d35a54fe7ee1f9fe7041bb",
      reason: "在表格与下方引用之间补空行",
      equivalent: true,
    },
  ],
  [
    "mdx/crash-taxonomy.json:1:input",
    {
      source: "bb77f45e40d0bd06b8e5fe9dd93e3781e0e142e4a7e21db38c2381e80276a366",
      output: "72fe45002b2b25149a0d1f9c6ecdaad3f4ce99d15dc61625ac03db44b60439a2",
      reason: "转义未闭合的花括号",
      equivalent: true,
    },
  ],
  [
    "perf/100.md",
    {
      source: "2e740f34d75b4e1bfcd23b18c7b8ec15df6ec2f4a182b78aec00e59469ea9948",
      output: "440f7774c2e488415f479c672a80083ae9ef6280c1bd9f4da9549ed29e75b88e",
      reason: "在直接相连的段落和列表之间补空行并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "perf/1000.md",
    {
      source: "8456ac78ddc72b605e6f684013ef57723d7629fd2e9de35bba3c2d4df3cce3c3",
      output: "f139d09b1a32248813f4bfca5ec8ac92625a4752475f42853b0c103b563827f8",
      reason: "在直接相连的段落和列表之间补空行并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "perf/10000.md",
    {
      source: "29b119dd6e9e0d12005d6db4b440c97972351f8326b397bc2dda3f4163f211ed",
      output: "f4ed96bc2b4affdac19dd0c8b257ad19612d4bad7bd09f3935404e7a2e4944bb",
      reason: "在直接相连的段落和列表之间补空行并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "perf/20000.md",
    {
      source: "e0e0c89990fd73ea150efe3259a60ac207e0a8afde48cb8d23cd78f33a261766",
      output: "837722366cbb4656cf09f2f6c30992b007fe0b7fffc3531a7649cc8f91fbf643",
      reason: "在直接相连的段落和列表之间补空行并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "perf/2500.md",
    {
      source: "93364823b1736b610f5ea53b67f562a1f997a2bb471032cfb6d79bd7727735d1",
      output: "f6bca327c50f2141bb676ca806f0a167a8fc9181386de0f01196200109ea59d1",
      reason: "在直接相连的段落和列表之间补空行并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "perf/500.md",
    {
      source: "907cc92eb5628a9e7ca82316e46dfc5a3a8caf7bc855f7b074b318f276418248",
      output: "e24db948981465bb7c52235b0569eff0be7e5fff3b6e555de119dc099324e904",
      reason: "在直接相连的段落和列表之间补空行并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "perf/5000.md",
    {
      source: "bb63b56fc08a3f66ec6b951ccb7dad70f2b925b3637e8580bed430f2eee15e0c",
      output: "c4c02edd497413bc18937c22990aeba64bd0b50586fa527cd3c41211d0f8d1c8",
      reason: "在直接相连的段落和列表之间补空行并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "perf/large-realistic.md",
    {
      source: "ef265e8e377d0c4f0649206aad1143753f7c6135a345f056c68265b9eb0f8e78",
      output: "4d5dd965fde1cbbf03206cf55d843d1ce62aece158e8ee475b2faafc753542f4",
      reason: "在紧邻正文的二级标题前补空行",
      equivalent: true,
    },
  ],
  [
    "regression/prd-6955-before.md",
    {
      source: "2df748352e0cbd8bd7b7ead80306a0aada659efc2d25d0e69d4a1f9e912a1405",
      output: "7c0d61435db4b5a80c62febc74dabd0eb55f2f2eecb4d76ffd4e9822d7e4b267",
      reason: "转义正文中不构成语法的波浪号并规范分隔符",
      equivalent: true,
    },
  ],
  [
    "regression/prd-6955-corrupted-triplicated.md",
    {
      source: "ded7bb5b69dc0a4907bb2c1e6839b40ae0c8be5402f4047e33f49aaaf04a4169",
      output: "6b54b8ff2f0a1746b36b23f9e9b98f45fd465042da5a6c17e79fa27e4c3c5373",
      reason: "转义正文中不构成语法的波浪号并规范分隔符",
      equivalent: true,
    },
  ],
]);

function checkSerialization(name: string, original: string, serialized: string) {
  const difference = serializationDifferences.get(name);
  if (!difference) {
    expect(serialized).toBe(original);
    return;
  }
  const digest = (text: string) => createHash("sha256").update(text).digest("hex");
  expect(digest(original), difference.reason).toBe(difference.source);
  expect(digest(serialized), difference.reason).toBe(difference.output);
  return difference;
}

test("逻辑样例 ID 按 POSIX 匹配，已知差异与普通样例都拒绝意外字节", () => {
  const ids = new Set(samples.map(({ name }) => name));
  for (const [id, difference] of serializationDifferences) {
    const windowsId = id.replaceAll(path.posix.sep, path.win32.sep);
    const normalized = fixtureId(windowsId, path.win32.sep);
    expect(normalized).toBe(id);
    expect(serializationDifferences.get(normalized)).toBe(difference);
    expect(ids.has(normalized)).toBe(true);
  }

  const known = fixtureId(String.raw`gfm\examples.json:2:markdown`, path.win32.sep);
  const original = samples.find(({ name }) => name === known)!.bytes.toString("utf8");
  expect(() => checkSerialization(known, original, "意外改写")).toThrow();
  expect(() => checkSerialization("ordinary.md", "原文", "意外改写")).toThrow();
});

test.each(samples)(
  "H01 源缓冲保留字节并经富文本 hydrate→serialize $name",
  async ({ name, bytes }) => {
    const original = bytes.toString("utf8");
    const fileBody = markdownFileBody(original);
    await withProvider(name, fileBody, async (provider) => {
      expect(provider.document.getText("source").toString()).toBe(fileBody);
      const fragment = provider.document.getXmlFragment("default");
      if (original.length > largeThreshold) {
        expect(provider.richReady).toBe(false);
        expect(fragment.length).toBe(0);
      }
      await provider.ensureRich();
      expect(provider.richReady).toBe(true);
      const rich = yXmlFragmentToProseMirrorRootNode(fragment, markdown.schema);
      const { frontmatter, body } = core.stripFrontmatter(fileBody);
      const { slot } = core.splitFmBoundarySlot(frontmatter, body);
      const serialized = restoreMarkdownFileEnvelope(
        original,
        core.composeWithDerivedBody(frontmatter, slot + markdown.mdManager.serialize(rich.toJSON())).md,
      );
      expect(
        Buffer.from(restoreMarkdownFileEnvelope(original, provider.document.getText("source").toString())).equals(
          bytes,
        ),
      ).toBe(true);
      const difference = checkSerialization(name, original, serialized);
      if (!difference) return;
      const canonicalize = createDocCanonicalizer(markdown.mdManager, {});
      expect(core.isParseEquivalentBridge(original, serialized, canonicalize), difference.reason).toBe(
        difference.equivalent,
      );
    });
  },
  360_000,
);

test("B05 同次替换属性与 Wiki 生成区不回灌旧链接尾段，后续输入只写一次", async () => {
  const page = (generation: string, claim: string) => {
    const ref =
      "huhu://knowledge/evidence/evd-" +
      generation.repeat(64) +
      "?revision=r-" +
      generation.repeat(36) +
      "#fragment=frag-" +
      generation.repeat(64);
    const line = "- " + claim + " [原句](" + ref + ")\n";
    return [
      "---",
      "title: 铜湾",
      "wiki:",
      "  sourceRefs:",
      "    - " + ref,
      "  inputManifestHash: " + generation.repeat(64),
      "---",
      "",
      "<!-- huhu:wiki:generated:start -->",
      "## Current picture\n",
      line,
      "## 关键结论\n",
      line.trimEnd(),
      "<!-- huhu:wiki:generated:end -->",
      "",
      "## 人工记录",
      "",
      "暂存的人工稿",
      "",
    ].join("\n");
  };
  const prior = page("a", "铜湾目前开放。");
  const next = page("b", "【争议】铜湾已经关闭。");
  await withProvider("wiki-update.md", prior, (provider) => {
    const { document } = provider;
    const source = document.getText("source");
    const fragment = document.getXmlFragment("default");
    const history = documentHistory(document);
    document.transact(() => bridge.replaceRawBody(document, next), host.FILE_LOAD_ORIGIN);
    provider.settleNow();
    expect(source.toString()).toBe(next);
    expect(history.undoStack).toHaveLength(0);
    const text = (fragment.get(fragment.length - 1) as Y.XmlElement).get(0) as Y.XmlText;
    expect(text.toString()).toContain("暂存的人工稿");
    document.transact(() => text.insert(text.length, "并继续"), ySyncPluginKey);
    provider.settleNow();
    expect(source.toString()).toContain("暂存的人工稿并继续");
    expect(source.toString()).not.toContain("a".repeat(20));
    expect(source.toString().split("并继续")).toHaveLength(2);
  });
});

test("B05 外部文件来源的正文更新不进入实际撤销历史", async () => {
  await withProvider("undo.md", "原文\n", (provider) => {
    const { document } = provider;
    const source = document.getText("source");
    const fragment = document.getXmlFragment("default");
    const history = documentHistory(document);
    document.transact(() => bridge.replaceRawBody(document, "外部版本\n"), host.FILE_LOAD_ORIGIN);
    provider.settleNow();
    expect(source.toString()).toBe("外部版本\n");
    expect(fragment.toString()).toContain("外部版本");
    expect(history.undoStack).toHaveLength(0);

    const sourceBinding = {};
    history.addTrackedOrigin(sourceBinding);
    document.transact(() => source.insert(0, "我的"), sourceBinding);
    provider.settleNow();
    expect(history.undoStack).toHaveLength(1);
    history.undo();
    provider.settleNow();
    expect(source.toString()).toBe("外部版本\n");
    expect(fragment.toString()).toContain("外部版本");
  });
});

test.each([
  { mode: "源码", lazyRich: true },
  { mode: "富文本", lazyRich: false },
])("B05 $mode 本地替换后加载外部全文，直接撤销不会插回旧字", async ({ lazyRich }) => {
  await withProvider(
    "reload.md",
    "A\n",
    (provider) => {
      const { document } = provider;
      const source = document.getText("source");
      const fragment = document.getXmlFragment("default");
      const history = documentHistory(document);
      const target = lazyRich ? source : ((fragment.get(0) as Y.XmlElement).get(0) as Y.XmlText);
      const origin = lazyRich ? {} : ySyncPluginKey;
      if (lazyRich) history.addTrackedOrigin(origin);
      document.transact(() => {
        target.delete(0, 1);
        target.insert(0, "B");
      }, origin);
      provider.settleNow();
      expect(source.toString()).toBe("B\n");
      expect(history.canUndo()).toBe(true);

      document.transact(() => bridge.replaceRawBody(document, "外部版本\n"), host.FILE_LOAD_ORIGIN);
      provider.settleNow();
      expect(source.toString()).toBe("外部版本\n");
      history.undo();
      provider.settleNow();
      expect(source.toString()).toBe("外部版本\n");
      expect(history.canRedo()).toBe(false);
      if (!lazyRich) expect(yXmlFragmentToProseMirrorRootNode(fragment, markdown.schema).textContent).toBe("外部版本");
    },
    lazyRich,
  );
});

test("B05 源码首次切到富文本保留撤销，加载外部全文后不能重做旧编辑", async () => {
  await withProvider(
    "lazy-history.md",
    "A\n",
    async (provider) => {
      const { document } = provider;
      const source = document.getText("source");
      const history = documentHistory(document);
      const cm = {};
      history.addTrackedOrigin(cm);
      document.transact(() => source.insert(1, "B"), cm);
      expect(provider.richReady).toBe(false);
      await provider.ensureRich();
      expect(source.toString()).toBe("AB\n");
      history.undo();
      provider.settleNow();
      expect(source.toString()).toBe("A\n");
      expect(history.canRedo()).toBe(true);

      document.transact(() => bridge.replaceRawBody(document, "外部版本\n"), host.FILE_LOAD_ORIGIN);
      provider.settleNow();
      expect(history.canRedo()).toBe(false);
      history.redo();
      provider.settleNow();
      expect(source.toString()).toBe("外部版本\n");
    },
    true,
  );
});

test("B05 源码与富文本交错替换同一片段可按顺序撤销和重做", async () => {
  await withProvider("history-overlap.md", "X\n", (provider) => {
    const doc = provider.document;
    const source = doc.getText("source");
    const fragment = doc.getXmlFragment("default");
    const rich = (fragment.get(0) as Y.XmlElement).get(0) as Y.XmlText;
    const history = documentHistory(doc);
    const check = (text: string) => {
      provider.settleNow();
      expect(source.toString().trimEnd()).toBe(text);
      expect(yXmlFragmentToProseMirrorRootNode(fragment, markdown.schema).textContent).toBe(text);
    };

    doc.transact(() => rich.insert(1, "A"), ySyncPluginKey);
    check("XA");
    history.stopCapturing();

    const cm = {};
    history.addTrackedOrigin(cm);
    doc.transact(() => {
      source.delete(1, 1);
      source.insert(1, "B");
    }, cm);
    check("XB");
    expect(history.undoStack).toHaveLength(2);
    history.undo();
    check("XA");
    history.undo();
    check("X");
    history.redo();
    check("XA");
    history.redo();
    check("XB");
  });
});
