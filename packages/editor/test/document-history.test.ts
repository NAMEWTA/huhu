import { ySyncPluginKey } from "@tiptap/y-tiptap";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { documentHistory } from "../src/vendor/open-knowledge/app/src/editor/document-history";
import { FORM_WRITE_ORIGIN } from "../src/vendor/open-knowledge/core/src/bridge/form-write-origin";

test("a pooled document reuses its history while mounted and renews it after an uncached view destroys it", () => {
  const doc = new Y.Doc();
  try {
    const first = documentHistory(doc);
    expect(documentHistory(doc)).toBe(first);
    first.destroy();

    const second = documentHistory(doc);
    expect(second).not.toBe(first);
    expect(documentHistory(doc)).toBe(second);
    doc.transact(() => doc.getText("source").insert(0, "edited"), ySyncPluginKey);
    expect(second.canUndo()).toBe(true);
    second.undo();
    expect(doc.getText("source").toString()).toBe("");
  } finally {
    doc.destroy();
  }
});

test("YAML property edits use the document undo stack and preserve body text", () => {
  const doc = new Y.Doc();
  const body = "\n# 正文\n\n正文中的 #普通文字\n";
  const source = doc.getText("source");
  source.insert(0, `---\ntitle: 初始\n---\n${body}`);
  const history = documentHistory(doc);
  try {
    doc.transact(() => {
      source.delete("---\ntitle: ".length, "初始".length);
      source.insert("---\ntitle: ".length, "新标题");
    }, FORM_WRITE_ORIGIN);
    expect(history.canUndo()).toBe(true);
    history.undo();
    expect(source.toString()).toBe(`---\ntitle: 初始\n---\n${body}`);
    history.redo();
    expect(source.toString()).toBe(`---\ntitle: 新标题\n---\n${body}`);
  } finally {
    doc.destroy();
  }
});
