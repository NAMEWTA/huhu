import path from "node:path";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { SearchIndex, tokenize, Vault, VaultIndex } from "../src/index.js";

const LEGACY_CJK = /[㐀-鿿豈-﫿]/;

/** Frozen pre-candidate tokenizer: never derive this oracle from the tested function. */
function legacyTokenize(text: string): string[] {
  const tokens: string[] = [];
  for (const chunk of text.toLowerCase().split(/[\s\p{P}\p{S}]+/u)) {
    if (!chunk) continue;
    let run = "";
    const flush = () => {
      if (run.length === 1) tokens.push(run);
      for (let i = 0; i + 1 < run.length; i++) tokens.push(run.slice(i, i + 2));
      run = "";
    };
    let word = "";
    for (const ch of chunk) {
      if (LEGACY_CJK.test(ch)) {
        if (word) {
          tokens.push(word);
          word = "";
        }
        run += ch;
      } else {
        flush();
        word += ch;
      }
    }
    flush();
    if (word) tokens.push(word);
  }
  return tokens;
}

test("普通英文、混合文本与现有 Unicode 分词的词序和重复项完全一致", () => {
  const words = [
    "",
    "HELLO",
    "common project",
    "snake_case",
    "repo-20261225",
    "résumé",
    "Cafe\u0301",
    "中文知识库",
    "a知b",
    "Mixed中English文",
    "㐀鿿豈﫿",
    "ῸΣ",
    "İstanbul",
    "かなカナ",
    "한글",
    "𠀀",
    "𐐀",
    "alpha🙂beta",
    "first\r\nsecond",
    "a\u200db",
    "标题123",
    "tag-123",
  ];
  for (const left of words) {
    for (const right of words) {
      for (const separator of ["", " ", ".", "\n"]) {
        const text = left + separator + right;
        expect(tokenize(text)).toEqual(legacyTokenize(text));
      }
    }
  }
  expect(tokenize("Common common 知识库 rare1rare1")).toEqual(["common", "common", "知识", "识库", "rare1rare1"]);
});

test("原始字段与新旧全文索引的前缀、混合查询、过滤和同分截断保持逐行相等", () => {
  const current = new SearchIndex();
  const reference = new SearchIndex({ index: legacyTokenize, query: legacyTokenize });
  const docs = Array.from({ length: 100 }, (_, i) => ({
    path: "Scoped/g" + (i < 50 ? 1 : 2) + "/doc" + String(i).padStart(3, "0") + ".md",
    kind: i % 4 === 0 ? "task" : "note",
    title: i % 2 ? "Release 版本" : "Release Notes",
    tags: i % 3 ? "project alpha" : "project 中文",
    body: "common common project 知识库 benchmark" + String(i).padStart(3, "0"),
  }));
  try {
    for (const doc of docs) {
      current.upsert(doc);
      reference.upsert(doc);
    }
    for (const count of [0, 1, 10, 50, 100]) {
      const allowed = new Set(docs.slice(0, count).map((doc) => doc.path));
      for (const query of ["common", "知识库", "common project", "benchmark000", "bench", "absent", "release 版本"]) {
        for (const kind of [undefined, "note", "task"] as const) {
          const options = { limit: 5, allow: (p: string) => allowed.has(p), ...(kind === undefined ? {} : { kind }) };
          expect(current.query(query, options)).toEqual(reference.query(query, options));
        }
      }
    }
    expect(current.query("common", { limit: 200 }).map((h) => h.path)).toHaveLength(100);
  } finally {
    current.close();
    reference.close();
  }
});

test("真实 Vault 词项磁盘内容、普通外部编辑后的投影与再次重建保持旧分词规则", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-tokenizer-parity-"));
  const vault = await Vault.open(dir.path, { create: true });
  const index = new VaultIndex(dir.path, vault.files);
  const docs = new Map([
    ["notes/a.md", "Weekly sprint report common project alphaonly\n"],
    ["notes/b.md", "知识库 笔记 Beta 中英 mixed betaonly\n"],
    ["notes/c.md", "Release résumé kana かな gammaonly\n"],
    ["notes/d.md", "Ordinary repeated repeated words deltaonly\n"],
  ]);
  const words = (text: string) => [...new Set(legacyTokenize(text))].join(" ");
  const expected = () =>
    [...docs]
      .map(([rel, body]) => ({
        path: rel,
        terms: JSON.stringify([path.posix.basename(rel, ".md"), body, "", rel].map(words)),
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  const persisted = () => {
    const db = new DatabaseSync(path.join(dir.path, ".huhu/cache/search.sqlite"), { readOnly: true });
    try {
      return db.prepare("SELECT path, terms FROM corpus WHERE path LIKE 'notes/%' ORDER BY path").all();
    } finally {
      db.close();
    }
  };
  try {
    mkdirSync(path.join(dir.path, "notes"), { recursive: true });
    for (const [rel, text] of docs) writeFileSync(path.join(dir.path, rel), text);
    expect(await index.build()).toBe(true);
    expect(index.searchCacheFailure).toBeUndefined();
    expect(
      index
        .entries("notes")
        .filter((row) => row.type === "file")
        .map((row) => row.path),
    ).toEqual([...docs.keys()]);
    expect(persisted()).toEqual(expected());
    expect(index.query("alphaonly").hits.map((hit) => hit.path)).toEqual(["notes/a.md"]);
    const relative = "notes/a.md";
    docs.set(relative, "Updated ordinary text 新增 changedonly\n");
    writeFileSync(path.join(dir.path, relative), docs.get(relative)!);
    index.applyChanges([{ path: relative, change: "modified" }]);
    expect(index.query("alphaonly").hits).toEqual([]);
    expect(index.query("changedonly").hits.map((hit) => hit.path)).toEqual([relative]);
    expect(persisted()).toEqual(expected());
    expect(await index.reindex()).toBe(true);
    expect(index.searchCacheFailure).toBeUndefined();
    expect(persisted()).toEqual(expected());
  } finally {
    await index.close();
    await vault.close();
  }
});
