import assert from "node:assert/strict";
import { test } from "vitest";
import { boundedLineTokens, linearMyersHunks } from "../src/line-diff.js";

function minimum(a: readonly string[], b: readonly string[]): number {
  const row = new Uint16Array(b.length + 1);
  for (const line of a) {
    let diagonal = 0;
    for (let j = 1; j <= b.length; j++) {
      const up = row[j]!;
      row[j] = line === b[j - 1] ? diagonal + 1 : Math.max(up, row[j - 1]!);
      diagonal = up;
    }
  }
  return a.length + b.length - 2 * row[b.length]!;
}

function verify(a: readonly string[], b: readonly string[]) {
  const hunks = linearMyersHunks(a, b);
  assert(hunks, JSON.stringify({ a, b }));
  let ai = 0,
    bi = 0,
    edits = 0;
  const aRebuilt: string[] = [],
    bRebuilt: string[] = [];
  const append = (to: string[], values: readonly string[]) => {
    for (const value of values) to.push(value);
  };
  for (const h of hunks) {
    assert(h.a0 >= ai && h.b0 >= bi && h.a1 >= h.a0 && h.b1 >= h.b0 && h.a1 <= a.length && h.b1 <= b.length);
    assert(h.a0 !== h.a1 || h.b0 !== h.b1);
    assert.deepEqual(a.slice(ai, h.a0), b.slice(bi, h.b0));
    append(aRebuilt, b.slice(bi, h.b0));
    append(aRebuilt, a.slice(h.a0, h.a1));
    append(bRebuilt, a.slice(ai, h.a0));
    append(bRebuilt, b.slice(h.b0, h.b1));
    edits += h.a1 - h.a0 + h.b1 - h.b0;
    ai = h.a1;
    bi = h.b1;
  }
  assert.deepEqual(a.slice(ai), b.slice(bi));
  append(aRebuilt, b.slice(bi));
  append(bRebuilt, a.slice(ai));
  assert.deepEqual(aRebuilt, a);
  assert.deepEqual(bRebuilt, b);
  assert.equal(edits, minimum(a, b));
  assert.deepEqual(linearMyersHunks(a, b), hunks);
}

function words(alphabet: string[], maximum: number): string[][] {
  const result: string[][] = [[]];
  let part: string[][] = [[]];
  for (let n = 1; n <= maximum; n++) {
    part = part.flatMap((w) => alphabet.map((token) => [...w, token]));
    result.push(...part);
  }
  return result;
}

test("线性空间中点脚本与独立小型LCS最短距离一致，重复行确定且双向保真", () => {
  let total = 0;
  for (const [alphabet, length] of [
    [["a\n", "b\n"], 7],
    [["a\n", "b\n", "c\n"], 4],
  ] as const) {
    const seq = words([...alphabet], length);
    for (const a of seq)
      for (const b of seq) {
        verify(a, b);
        total++;
      }
  }
  assert.equal(total, 79666);
}, 30_000);

test("固定普通随机对、近四百万旧预算反序和极薄对仍得到最短脚本", () => {
  let seed = 0x2cc74be5;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  const alphabet = ["hello\n", "apple\n", "world\n", "\uFEFF\r\n", "same\r\n", "z"];
  for (let i = 0; i < 2500; i++) {
    const a = Array.from({ length: rnd() % 81 }, () => alphabet[rnd() % alphabet.length]!);
    const b = Array.from({ length: rnd() % 81 }, () => alphabet[rnd() % alphabet.length]!);
    verify(a, b);
  }
  const dense = Array.from({ length: 2000 }, (_, i) => `line ${i}\n`);
  verify(dense, [...dense].reverse());
  verify(
    ["one\n"],
    Array.from({ length: 20000 }, (_, i) => `other ${i}\n`),
  );
  verify(
    ["one\n", "two\n", "one\n"],
    Array.from({ length: 140000 }, (_, i) => (i % 3 === 1 ? "two\n" : "one\n")),
  );
  verify(
    Array.from({ length: 140000 }, (_, i) => (i === 70000 ? "last\n" : "first\n")),
    ["first\n", "some\n", "last\n", "first\n"],
  );
}, 30_000);

test("分行逐字保留BOM、CRLF、空行、没有末尾LF，并有输入工作及输出硬限", () => {
  for (const text of ["", "a", "a\n", "\n", "\n\n", "a\r\nb", "\uFEFFa\r\n\r\nb\n", "a\rb\n", "a\r"])
    assert.deepEqual(boundedLineTokens(text), text.match(/[^\n]*\n|[^\n]+$/g) ?? []);
  assert.equal(boundedLineTokens("\n".repeat(1_000_001)), null);
  const order = Array.from({ length: 5000 }, (_, i) => `line ${i}\n`);
  assert.equal(linearMyersHunks(order, [...order].reverse()), null);
  const a = Array.from({ length: 120002 }, (_, i) => (i % 2 ? `shared ${i}\n` : `left ${i}\n`));
  const b = a.map((v, i) => (i % 2 ? v : `right ${i}\n`));
  assert.equal(linearMyersHunks(a, b), null);
}, 30_000);
