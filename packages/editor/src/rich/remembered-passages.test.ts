import { Schema } from "@tiptap/pm/model";
import { expect, test } from "vitest";
import { rememberedPassageDecorations } from "./remembered-passages";

const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*" },
    text: {},
  },
  marks: { strong: {} },
});

test("decorates a remembered passage across Markdown formatting and blocks without changing the document", () => {
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, [
      schema.text("Please "),
      schema.text("verify", [schema.mark("strong")]),
      schema.text(" now"),
    ]),
    schema.node("paragraph", null, schema.text("Record it.")),
  ]);
  const original = doc.toJSON();
  const exact = "verify** now\n\nRecord it";
  const mark = rememberedPassageDecorations(doc, [
    { exact, prefix: "Please **", suffix: ".", start: 9, end: 9 + exact.length },
  ]).find();
  expect(mark).toHaveLength(1);
  expect(doc.textBetween(mark[0]!.from, mark[0]!.to, "\n")).toBe("verify now\nRecord it");
  expect(doc.toJSON()).toEqual(original);
});

test("does not decorate an ambiguous or rewritten passage", () => {
  const exact = "verify now";
  const passage = { exact, prefix: "", suffix: "", start: 0, end: exact.length };
  const duplicate = schema.node("doc", null, schema.node("paragraph", null, schema.text("verify now, verify now")));
  expect(rememberedPassageDecorations(duplicate, [passage]).find()).toEqual([]);
  const rewritten = schema.node("doc", null, schema.node("paragraph", null, schema.text("Please schedule tomorrow.")));
  expect(rememberedPassageDecorations(rewritten, [{ ...passage, prefix: "Please ", suffix: "." }]).find()).toEqual([]);
});
