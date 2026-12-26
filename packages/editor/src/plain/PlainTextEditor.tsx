import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from "@codemirror/commands";
import { json, jsonParseLinter } from "@codemirror/lang-json";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter } from "@codemirror/lint";
import { search, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, drawSelection, highlightSpecialChars, keymap, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import {
  detectPlainFormat,
  formatJsonText,
  lineSeparatorFor,
  restoreBom,
  stripBom,
  type FormatResult,
} from "./plain-text-format.js";

/** `.txt` / `.json` 的 CodeMirror 6 编辑器：不绑 Y，直接以会话文本为准；保存路径不重写内容（F01 / F02）。 */
export type PlainTextLanguage = "text" | "json";

export interface PlainTextEditorProps {
  /** 文档标识：变化时重建编辑器状态（换文件）。 */
  documentId: string;
  /** 会话里的原样字符串（含 BOM / 原换行）。 */
  value: string;
  language: PlainTextLanguage;
  readOnly?: boolean;
  ariaLabel: string;
  onChange: (next: string) => void;
}

export interface PlainTextEditorHandle {
  focus: () => void;
  /** JSON 显式格式化：解析失败时返回错误且不改动文本。 */
  formatJson: () => FormatResult;
}

const externalUpdate = Annotation.define<boolean>();

const highlight = HighlightStyle.define([
  { tag: [tags.propertyName, tags.attributeName], color: "var(--editor-plain-hl-property)" },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--editor-plain-hl-string)" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: "var(--editor-plain-hl-number)" },
  { tag: [tags.keyword, tags.operatorKeyword], color: "var(--editor-plain-hl-keyword)" },
  {
    tag: [tags.punctuation, tags.separator, tags.brace, tags.squareBracket],
    color: "var(--editor-plain-hl-punctuation)",
  },
  { tag: tags.invalid, color: "var(--editor-plain-hl-invalid)" },
]);

const baseTheme = EditorView.theme({
  "&": { height: "100%", color: "var(--editor-plain-fg)", backgroundColor: "var(--editor-plain-bg)" },
  ".cm-scroller": {
    fontFamily: "var(--font-code)",
    fontSize: "var(--editor-plain-body-size)",
    lineHeight: "var(--editor-plain-body-leading)",
    overflow: "auto",
  },
  ".cm-content": { caretColor: "var(--editor-plain-fg)", padding: "8px 0" },
  ".cm-gutters": {
    backgroundColor: "var(--editor-plain-bg-panel)",
    color: "var(--editor-plain-fg-faint)",
    border: "none",
  },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
    backgroundColor: "var(--editor-plain-selection-bg)",
  },
  ".cm-searchMatch": { backgroundColor: "var(--editor-plain-search-bg)" },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "var(--editor-plain-search-bg-active)" },
  ".cm-panels": {
    backgroundColor: "var(--editor-plain-bg-panel)",
    color: "var(--editor-plain-fg)",
    borderColor: "var(--editor-plain-border)",
  },
  ".cm-specialChar": { color: "var(--editor-plain-hl-invalid)" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--editor-plain-hl-invalid)" },
});

const access = new Compartment();
const lineEnding = new Compartment();
const lineConfig = (separator: string | null) => (separator ? EditorState.lineSeparator.of(separator) : []);
const permission = (readOnly: boolean) => [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
function buildExtensions(opts: {
  language: PlainTextLanguage;
  readOnly: boolean;
  separator: string | null;
  ariaLabel: string;
  onDoc: (text: string) => void;
}): Extension[] {
  const ext: Extension[] = [
    lineNumbers(),
    highlightSpecialChars(),
    history(),
    drawSelection(),
    search({ top: true }),
    EditorView.lineWrapping,
    baseTheme,
    syntaxHighlighting(highlight),
    keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
    EditorView.contentAttributes.of({ "aria-label": opts.ariaLabel, "aria-multiline": "true" }),
    access.of(permission(opts.readOnly)),
    lineEnding.of(lineConfig(opts.separator)),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && !u.transactions.some((t) => t.annotation(externalUpdate))) opts.onDoc(u.state.sliceDoc());
    }),
  ];
  if (opts.language === "json") ext.push(json(), linter(jsonParseLinter()), lintGutter());
  return ext;
}

export const PlainTextEditor = forwardRef<PlainTextEditorHandle, PlainTextEditorProps>(function PlainTextEditor(
  { documentId, value, language, readOnly = false, ariaLabel, onChange },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const bomRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  const format = useMemo(() => detectPlainFormat(value), [value]);
  const { separator, editable } = lineSeparatorFor(format.eol);
  const locked = readOnly || !editable;
  // 切换文件时隔离历史。权限与换行切换在同一视图更新。
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    bomRef.current = format.bom;
    const state = EditorState.create({
      doc: stripBom(valueRef.current),
      extensions: buildExtensions({
        language,
        readOnly: locked,
        separator,
        ariaLabel,
        onDoc: (text) => onChangeRef.current(restoreBom(text, bomRef.current)),
      }),
    });
    const view = new EditorView({ state, parent: el });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // value 只在“换文件”时用于初始化；之后的外部更新走下面的同步 effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, language, ariaLabel]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const effects = [];
    if (view.state.readOnly !== locked) effects.push(access.reconfigure(permission(locked)));
    // 删除最后一个换行后仍保留原文件的行分隔符，撤销时可恢复原字节。
    if (format.eol !== "none" && view.state.lineBreak !== (separator ?? "\n"))
      effects.push(lineEnding.reconfigure(lineConfig(separator)));
    if (effects.length) view.dispatch({ effects });
  }, [locked, format.eol, separator]);

  // 外部更新（接受磁盘版本 / 保留我的修改后的会话文本）：与编辑器内容不同才替换，且不触发 onChange
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    bomRef.current = format.bom;
    const current = view.state.sliceDoc();
    const next = editable ? stripBom(value) : stripBom(value).replace(/\r\n?/g, "\n");
    // sliceDoc() 以 lineSeparator 连接，因此与会话文本直接可比
    if (current === next) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: next },
      annotations: externalUpdate.of(true),
    });
  }, [value, editable, format.bom]);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => viewRef.current?.focus(),
      formatJson: () => {
        const view = viewRef.current;
        if (!view) return { ok: false, message: "编辑器未就绪" };
        if (view.state.readOnly) return { ok: false, message: "编辑器当前处于只读状态" };
        const current = restoreBom(view.state.sliceDoc(), bomRef.current);
        const r = formatJsonText(current);
        if (!r.ok || r.text === current) return r;
        const next = stripBom(r.text);
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: next },
          annotations: isolateHistory.of("full"),
          userEvent: "input.format",
        });
        return r;
      },
    }),
    [],
  );

  return <div ref={host} className="editor-plain-editor" data-language={language} data-testid="plain-text-editor" />;
});
