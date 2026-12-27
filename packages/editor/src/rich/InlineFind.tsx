import { Button, IconButton } from "@huhu/ui";
import { CaseSensitive, ChevronDown, ChevronUp, WholeWord, X } from "lucide-react";
import {
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from "react";
import { matchesKeyboardShortcut } from "@/lib/keyboard-shortcuts";
import { isOverlayLayerOpen } from "@/lib/overlay-layers";
import { highlight, markLayer, useMarks, useSurface } from "./editor-marks";
import { findRanges, normalizeLines, replaceRanges } from "./inline-find";
import { useReadingWikiLinks } from "./ReadingWikiLinks";
import { isSourceSurface } from "./editor-surface";
import { sourceOverlays } from "./source-view";

const layer = markLayer("huhu-inline-find");
export type FindHandle = { open(): void };

export function InlineFind({
  ref,
  scope,
  docName,
  source,
  reading,
  readOnly,
  chinese,
  separateUndo,
}: {
  ref: Ref<FindHandle>;
  scope: RefObject<HTMLDivElement | null>;
  docName: string;
  source: boolean;
  reading: boolean;
  readOnly: boolean;
  chinese: boolean;
  separateUndo(): void;
}) {
  const surface = useSurface(docName, source);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [sensitive, setSensitive] = useState(false);
  const [whole, setWhole] = useState(false);
  const [index, setIndex] = useState(0);
  const [revision, changed] = useReducer((value: number) => value + 1, 0);
  const composing = useRef(false);
  const find = useRef<HTMLTextAreaElement>(null);
  const replace = useRef<HTMLTextAreaElement>(null);
  const focusReplace = useRef(false);
  const active = open && surface && (isSourceSurface(surface) || !surface.isDestroyed) ? surface : null;
  const doc = active?.state.doc;
  const hits = useMemo(() => {
    if (!doc || !query) return [];
    return findRanges("descendants" in doc ? doc : doc.toString(), query, sensitive, whole);
  }, [doc, query, sensitive, whole, revision]);
  const current = Math.min(index, Math.max(0, hits.length - 1));
  const marks = useMemo(() => (active ? highlight(active, hits, current) : null), [active, hits, current]);
  useMarks(active, layer, marks, changed);
  useReadingWikiLinks(reading ? surface : null, hits, current);
  const hit = hits[current];
  useLayoutEffect(() => {
    if (!active || !hit) return;
    if (isSourceSurface(active)) sourceOverlays().scrollNearest(active, hit.from);
    else {
      const target = active.view.dom.querySelector(".editor-find-match-active:not([hidden])");
      target?.scrollIntoView?.({ block: "nearest" });
    }
  }, [active, hit, reading]);
  function search(text: string) {
    setInput(text);
    setQuery(normalizeLines(text));
    setIndex(0);
  }
  function focusInput() {
    const field = focusReplace.current && !readOnly ? replace.current : find.current;
    field?.focus();
    field?.select();
  }
  useLayoutEffect(() => {
    if (open) focusInput();
  }, [open, source, readOnly]);
  function show(withReplace = false) {
    focusReplace.current = withReplace;
    if (open) return focusInput();
    if (surface) {
      const selected = isSourceSurface(surface) ? surface.state.selection.main : surface.state.selection;
      if (!selected.empty)
        search(
          isSourceSurface(surface)
            ? surface.state.sliceDoc(selected.from, selected.to)
            : surface.state.doc.textBetween(selected.from, selected.to, "\n"),
        );
    }
    setOpen(true);
  }
  useImperativeHandle(ref, () => ({ open: () => show() }));
  function close() {
    composing.current = false;
    setOpen(false);
    if (!surface) return;
    const target = isSourceSurface(surface) ? surface.contentDOM : surface.view.dom;
    if (!target.isContentEditable && !target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  function move(delta: number) {
    if (hits.length) setIndex((current + delta + hits.length) % hits.length);
  }
  function apply(all: boolean) {
    if (!active || !hit || readOnly || composing.current || active.state.doc !== doc) return;
    if (!replaceRanges(active, all ? hits : [hit], replacement, separateUndo)) return;
    if (all) setIndex(0);
    else {
      const next = findRanges(
        isSourceSurface(active) ? active.state.doc.toString() : active.state.doc,
        query,
        sensitive,
        whole,
      );
      setIndex(
        Math.max(
          0,
          next.findIndex((match) => match.from >= hit.from + normalizeLines(replacement).length),
        ),
      );
    }
  }
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || composing.current) return;
      const start = matchesKeyboardShortcut(event, "find");
      const edit = matchesKeyboardShortcut(event, "replace");
      const next = open && matchesKeyboardShortcut(event, "find-next");
      const previous = open && matchesKeyboardShortcut(event, "find-previous");
      const dismiss = open && event.key === "Escape";
      const enter =
        open && event.key === "Enter" && (event.target === find.current || event.target === replace.current);
      if (!start && !edit && !next && !previous && !dismiss && !enter) return;
      const root = scope.current;
      if (!root || root.closest("[inert],[hidden]") || !root.getClientRects().length || isOverlayLayerOpen()) return;
      // showModal() makes background elements inert without an inert attribute.
      const owner = root.closest("dialog[open]");
      if (owner) {
        if (!(event.target instanceof Element) || event.target.closest("dialog[open]") !== owner) return;
      } else if (root.ownerDocument.querySelector("dialog[open]")) return;
      if (
        event.target instanceof Element &&
        !root.contains(event.target) &&
        event.target.closest("input,textarea,[contenteditable=true],[role=dialog]")
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (start || edit) show(edit);
      else if (dismiss) close();
      else if (enter && event.target === replace.current) apply(false);
      else move(previous || (enter && event.shiftKey) ? -1 : 1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  if (!open) return null;
  const label = chinese ? "文内查找" : "Find in document";
  return (
    <div
      role="search"
      aria-label={label}
      className="editor-inline-find"
      data-testid="find-replace-bar"
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        if (find.current && event.target === find.current) search(find.current.value);
      }}
    >
      <textarea
        ref={find}
        rows={1}
        aria-label={label}
        placeholder={label}
        value={input}
        onChange={(e) => (composing.current ? setInput(e.target.value) : search(e.target.value))}
      />
      <IconButton
        icon={CaseSensitive}
        label={chinese ? "区分大小写" : "Match case"}
        aria-pressed={sensitive}
        onClick={() => {
          setSensitive(!sensitive);
          setIndex(0);
        }}
      />
      <IconButton
        icon={WholeWord}
        label={chinese ? "全词匹配" : "Whole word"}
        aria-pressed={whole}
        onClick={() => {
          setWhole(!whole);
          setIndex(0);
        }}
      />
      <span role="status">
        {hit ? current + 1 : 0} / {hits.length}
      </span>
      <IconButton
        icon={ChevronUp}
        label={chinese ? "上一处" : "Previous match"}
        disabled={!hit}
        onClick={() => move(-1)}
      />
      <IconButton
        icon={ChevronDown}
        label={chinese ? "下一处" : "Next match"}
        disabled={!hit}
        onClick={() => move(1)}
      />
      <textarea
        ref={replace}
        rows={1}
        disabled={readOnly}
        aria-label={chinese ? "替换为" : "Replace with"}
        placeholder={readOnly ? (chinese ? "只读，仅查找" : "Find only") : chinese ? "替换为" : "Replace with"}
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
      />
      <Button disabled={readOnly || !hit} onClick={() => apply(false)}>
        {chinese ? "替换" : "Replace"}
      </Button>
      <Button disabled={readOnly || !hit} onClick={() => apply(true)}>
        {chinese ? "全部替换" : "Replace all matches"}
      </Button>
      <IconButton icon={X} label={chinese ? "关闭查找" : "Close find"} onClick={close} />
    </div>
  );
}
