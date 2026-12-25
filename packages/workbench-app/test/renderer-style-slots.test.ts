// @vitest-environment jsdom
import { expect, test } from "vitest";
import { ensureRendererStyles, type RendererStyleSlot } from "../src/renderer-style-slots.js";
function frame() {
  const doc = document.implementation.createHTMLDocument("skin");
  const base = doc.createElement("base");
  base.href = "https://local.test/";
  const anchor = doc.createElement("meta");
  anchor.name = "huhu-workbench-styles-end";
  doc.head.append(base, anchor);
  return doc;
}
const sheets = (d: Document) => Array.from(d.head.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]"));
test("admit one ordered stylesheet per immutable source even when later sections are inserted between earlier links", async () => {
  const d = frame();
  let ready = false;
  const gate = [
    [10, "/a.css"],
    [30, "/c.css"],
  ] as const;
  const p = ensureRendererStyles(gate, d).then(() => {
    ready = true;
  });
  const first = sheets(d);
  expect(first.map((x) => x.dataset.huhuStyleSlot)).toEqual(["10", "30"]);
  const active = ensureRendererStyles(
    [
      [20, "/b.css"],
      [30, "/c.css"],
      [40, "/d.css"],
    ],
    d,
  );
  const all = sheets(d);
  expect(all.map((x) => x.dataset.huhuStyleSlot)).toEqual(["10", "20", "30", "40"]);
  expect(all[0]).toBe(first[0]);
  expect(all[2]).toBe(first[1]);
  all[3]!.dispatchEvent(new Event("load"));
  all[2]!.dispatchEvent(new Event("load"));
  all[1]!.dispatchEvent(new Event("load"));
  await Promise.resolve();
  expect(ready).toBe(false);
  all[0]!.dispatchEvent(new Event("load"));
  await Promise.all([active, p, ensureRendererStyles(gate, d)]);
  expect(ready).toBe(true);
  expect(sheets(d)).toEqual(all);
  expect(all.at(-1)?.nextElementSibling?.getAttribute("name")).toBe("huhu-workbench-styles-end");
});
test("only a failed link is retried, no foreign origin or changed slot overwrites previously accepted styling", async () => {
  const d = frame();
  const slots: RendererStyleSlot[] = [
    [1, "/a.css"],
    [4, "/d.css"],
  ];
  const p = ensureRendererStyles(slots, d);
  const [a, b] = sheets(d);
  a!.dispatchEvent(new Event("load"));
  b!.dispatchEvent(new Event("error"));
  await expect(p).rejects.toThrow();
  expect(sheets(d)).toEqual([a]);
  const retry = ensureRendererStyles(slots, d);
  const replacement = sheets(d)[1]!;
  expect(replacement).not.toBe(b);
  replacement.dispatchEvent(new Event("load"));
  await retry;
  await expect(ensureRendererStyles([[1, "/changed.css"]], d)).rejects.toThrow();
  await expect(ensureRendererStyles([[0, "https://other.test/x.css"]], d)).rejects.toThrow();
  const d2 = frame(),
    other = ensureRendererStyles([[1, "/a.css"]], d2);
  expect(sheets(d2)[0]).not.toBe(a);
  sheets(d2)[0]!.dispatchEvent(new Event("load"));
  await other;
});
