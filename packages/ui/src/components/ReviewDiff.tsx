import { createTwoFilesPatch, diffLines, diffWordsWithSpace, parsePatch } from "diff";
import { ArrowDown, ArrowUp, Download, GitCompareArrows } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileIcon } from "./FileIcon.js";
import { CopyFeedbackButton } from "./feedback.js";
import type { ClipboardWriter } from "./clipboard.js";
import { Segmented } from "./Segmented.js";
import { Badge, Button } from "./ui.js";

interface SplitRow {
  kind: "same" | "change" | "remove" | "add";
  left?: number | null;
  right?: number | null;
  old?: string | undefined;
  new?: string | undefined;
}
interface UnifiedRow {
  kind: "same" | "remove" | "add";
  left?: number;
  right?: number;
  text: string;
}
export interface DiffResult {
  split: SplitRow[];
  unified: UnifiedRow[];
  added: number;
  removed: number;
}

const lines = (value: string): string[] => {
  const a = value.split("\n");
  if (value.endsWith("\n")) a.pop();
  return a;
};

function diffRowBuilder() {
  const result: DiffResult = { split: [], unified: [], added: 0, removed: 0 };
  let left = 1;
  let right = 1;
  return {
    result,
    seek(oldStart: number, newStart: number) {
      left = oldStart;
      right = newStart;
    },
    same(text: string) {
      result.split.push({ kind: "same", left, right, old: text, new: text });
      result.unified.push({ kind: "same", left: left++, right: right++, text });
    },
    change(before: readonly string[], after: readonly string[]) {
      result.removed += before.length;
      result.added += after.length;
      before.forEach((text, index) => result.unified.push({ kind: "remove", left: left + index, text }));
      after.forEach((text, index) => result.unified.push({ kind: "add", right: right + index, text }));
      for (let index = 0; index < Math.max(before.length, after.length); index++) {
        const old = before[index];
        const next = after[index];
        result.split.push({
          kind: old === undefined ? "add" : next === undefined ? "remove" : "change",
          left: old === undefined ? null : left++,
          right: next === undefined ? null : right++,
          old,
          new: next,
        });
      }
    },
  };
}

/** 行级差异（并排 + 统一两种行表）。逻辑取自原型 review-components.jsx。 */
export function buildDiffRows(before: string, after: string, ignoreWhitespace = false): DiffResult {
  const parts = diffLines(before, after, { ignoreWhitespace, maxEditLength: 12000 });
  if (!parts) throw new Error("差异超过计算预算，请导出两个版本后使用本地差异工具查看。");
  const rows = diffRowBuilder();
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index]!;
    if (part.removed) rows.change(lines(part.value), parts[index + 1]?.added ? lines(parts[++index]!.value) : []);
    else if (part.added) rows.change([], lines(part.value));
    else lines(part.value).forEach(rows.same);
  }
  return rows.result;
}

/** 只渲染 Git 提供的 hunk，保留原文件行号和 hunk 之间的空档。 */
export function buildPatchRows(patch: string): DiffResult {
  const rows = diffRowBuilder();
  for (const file of parsePatch(patch)) {
    for (const hunk of file.hunks) {
      rows.seek(hunk.oldStart, hunk.newStart);
      const before: string[] = [];
      const after: string[] = [];
      function flush() {
        rows.change(before, after);
        before.length = 0;
        after.length = 0;
      }
      for (const line of hunk.lines) {
        const text = line.slice(1);
        if (line.startsWith("-")) before.push(text);
        else if (line.startsWith("+")) after.push(text);
        else if (line.startsWith(" ")) {
          flush();
          rows.same(text);
        }
      }
      flush();
    }
  }
  return rows.result;
}

function Inline({
  oldText,
  newText,
  side,
}: {
  oldText: string | undefined;
  newText: string | undefined;
  side: "old" | "new";
}) {
  if (oldText === undefined || newText === undefined || oldText.length + newText.length > 2500)
    return <>{(side === "old" ? oldText : newText) || " "}</>;
  const pieces = diffWordsWithSpace(oldText, newText);
  return (
    <>
      {pieces
        .filter((p) => (side === "old" ? !p.added : !p.removed))
        .map((p, i) => (
          <span key={i} className={p.added ? "hu-review-word-added" : p.removed ? "hu-review-word-removed" : undefined}>
            {p.value}
          </span>
        ))}
    </>
  );
}

const save = (name: string, text: string): void => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};

type Comparison = { labels: readonly [string, string]; notes?: readonly string[] };
export type ReviewDiffProps = {
  path?: string;
  writeClipboard?: ClipboardWriter | undefined;
  mode?: "split" | "unified";
  onLineSelect?(s: { side: "old" | "new"; line: number; path: string }): void;
} & (
  | { gitPatch?: never; comparison?: Comparison; before?: string; after?: string }
  | { gitPatch: string; comparison: Comparison; before?: never; after?: never }
);

/** 差异审查（原型 ReviewDiff）：并排 / 统一，忽略空白，折叠未更改上下文，逐处跳转，选择行号，复制 / 导出补丁。 */
export function ReviewDiff({
  before = "",
  after = "",
  path = "document.md",
  mode = "split",
  comparison,
  gitPatch,
  onLineSelect,
  writeClipboard,
}: ReviewDiffProps) {
  const [layout, setLayout] = useState<"split" | "unified">(mode);
  const [ignoreWhitespace, setIgnore] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [selected, setSelected] = useState<{ side: "old" | "new"; line: number } | null>(null);
  const [cursor, setCursor] = useState(-1);
  const host = useRef<HTMLElement>(null);
  useEffect(() => setLayout(mode), [mode]);
  useEffect(() => {
    setExpanded({});
    setSelected(null);
    setCursor(-1);
  }, [before, after, path, gitPatch]);
  const result = useMemo<DiffResult | { error: string }>(() => {
    try {
      if (gitPatch !== undefined) return buildPatchRows(gitPatch);
      if (before.length + after.length > 800000)
        return { error: "文档较大，双版本合计超过 800,000 字符；请下载原文，使用本地差异工具审阅。" };
      return buildDiffRows(before, after, ignoreWhitespace);
    } catch (e) {
      return {
        error:
          gitPatch !== undefined ? "Git 差异超出预览范围或格式不完整。" : e instanceof Error ? e.message : String(e),
      };
    }
  }, [before, after, ignoreWhitespace, gitPatch]);
  const error = "error" in result ? result.error : null;
  const ok = "error" in result ? null : result;
  const rows: (SplitRow | UnifiedRow)[] = ok ? ok[layout] : [];
  const changed = rows.map((r, i) => (r.kind !== "same" ? i : null)).filter((x): x is number => x !== null);
  const visible: ({ row: SplitRow | UnifiedRow; index: number } | { fold: true; start: number; count: number })[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (!showAll && rows[i]!.kind === "same") {
      let end = i;
      while (end < rows.length && rows[end]!.kind === "same") end++;
      if (end - i > 8 && !expanded[i]) {
        for (let j = i; j < i + 3; j++) visible.push({ row: rows[j]!, index: j });
        visible.push({ fold: true, start: i, count: end - i - 6 });
        for (let j = end - 3; j < end; j++) visible.push({ row: rows[j]!, index: j });
        i = end - 1;
        continue;
      }
    }
    visible.push({ row: rows[i]!, index: i });
  }
  const patch = () => createTwoFilesPatch(`a/${path}`, `b/${path}`, before, after);
  const jump = (delta: number) => {
    if (!changed.length) return;
    const next = (cursor + delta + changed.length) % changed.length;
    setCursor(next);
    setShowAll(true);
    setTimeout(
      () =>
        host.current
          ?.querySelector(`[data-review-row="${changed[next]}"]`)
          ?.scrollIntoView?.({ block: "center", behavior: "smooth" }),
      0,
    );
  };
  const choose = (side: "old" | "new", line: number | null | undefined) => {
    if (!line) return;
    setSelected({ side, line });
    onLineSelect?.({ side, line, path });
  };
  const fileName = path.split("/").at(-1) ?? path;
  const empty =
    gitPatch && /^(?:Binary files |GIT binary patch)/mu.test(gitPatch)
      ? "二进制文件，可查看路径和状态。"
      : gitPatch
        ? "只有文件属性或路径发生变化。"
        : "没有文本差异。";
  const labels = comparison?.labels;
  const modeControl = (
    <Segmented<"split" | "unified">
      label="差异布局"
      value={layout}
      onChange={(value) => {
        setLayout(value);
        setCursor(-1);
      }}
      options={
        comparison
          ? [
              { value: "unified", label: "统一" },
              { value: "split", label: "并排" },
            ]
          : [
              { value: "split", label: "并排" },
              { value: "unified", label: "统一" },
            ]
      }
    />
  );
  return (
    <section
      className={`hu-review-diff${comparison ? " hu-review-comparison" : ""}`}
      aria-label={comparison ? `差异 ${path}` : `差异审查 ${path}`}
      ref={host}
    >
      <header className="hu-review-header">
        <div className="hu-review-file">
          {comparison ? <FileIcon name={path} /> : <GitCompareArrows size={16} aria-hidden />}
          <strong title={path}>{path}</strong>
          {!comparison && !error ? (
            <>
              <span className="hu-review-count-add">+{ok?.added ?? 0}</span>
              <span className="hu-review-count-remove">−{ok?.removed ?? 0}</span>
              {!changed.length ? <Badge>无差异</Badge> : null}
            </>
          ) : null}
        </div>
        {comparison ? (
          <div className="hu-review-comparison-modes">
            <small>
              {comparison.labels[0]} → {comparison.labels[1]}
            </small>
            {modeControl}
          </div>
        ) : (
          modeControl
        )}
      </header>
      {!comparison && (
        <div className="hu-review-toolbar">
          <label className="hu-review-check">
            <input type="checkbox" checked={ignoreWhitespace} onChange={(e) => setIgnore(e.target.checked)} />
            忽略行首尾空白
          </label>
          <label className="hu-review-check">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            显示全部上下文
          </label>
          <div className="hu-flex-fill" />
          <Button variant="ghost" icon={ArrowUp} disabled={!changed.length} onClick={() => jump(-1)} title="上一处更改">
            上一处
          </Button>
          <Button variant="ghost" icon={ArrowDown} disabled={!changed.length} onClick={() => jump(1)}>
            下一处
          </Button>
        </div>
      )}
      {comparison?.notes?.map((message) => (
        <p key={message} role="status">
          {message}
        </p>
      ))}
      {error ? (
        <div className="hu-review-large" role="alert">
          <p>{error}</p>
          {gitPatch === undefined ? (
            <>
              <Button onClick={() => save(`before-${fileName}`, before)}>下载旧版本</Button>
              <Button onClick={() => save(`after-${fileName}`, after)}>下载新版本</Button>
            </>
          ) : null}
        </div>
      ) : comparison && !rows.length ? (
        <p role="status">{empty}</p>
      ) : (
        <div className={`hu-review-body hu-review-${layout}`}>
          {!comparison || layout === "split" ? (
            <div className="hu-review-column-labels">
              {layout === "split" ? (
                <>
                  <span>{labels?.[0] ?? "修改前"}</span>
                  <span>{labels?.[1] ?? "修改后"}</span>
                </>
              ) : (
                <span>统一差异 · − 删除 / + 新增</span>
              )}
            </div>
          ) : null}
          {visible.map((v) => {
            if ("fold" in v)
              return (
                <button
                  key={`f${v.start}`}
                  type="button"
                  className="hu-review-fold"
                  onClick={() => setExpanded({ ...expanded, [v.start]: true })}
                >
                  展开 {v.count} 行未更改内容
                </button>
              );
            const { row, index } = v;
            if (layout === "split") {
              const r = row as SplitRow;
              return (
                <div
                  className={`hu-review-split-row ${r.kind} ${changed[cursor] === index ? "hu-review-current" : ""}`}
                  key={index}
                  data-review-row={index}
                >
                  <div
                    className={`hu-review-side ${r.old === undefined ? "hu-review-void" : ""} ${r.kind === "remove" || r.kind === "change" ? "removed" : ""}`}
                  >
                    {comparison ? (
                      <i aria-hidden="true">{r.old !== undefined && r.kind !== "same" ? "−" : " "}</i>
                    ) : (
                      <button
                        type="button"
                        className={selected?.side === "old" && selected.line === r.left ? "selected" : ""}
                        onClick={() => choose("old", r.left)}
                        disabled={!r.left}
                        aria-label={`旧版本第 ${r.left || 0} 行`}
                      >
                        {r.left || ""}
                      </button>
                    )}
                    <code>
                      <Inline oldText={r.old} newText={r.new} side="old" />
                    </code>
                  </div>
                  <div
                    className={`hu-review-side ${r.new === undefined ? "hu-review-void" : ""} ${r.kind === "add" || r.kind === "change" ? "added" : ""}`}
                  >
                    {comparison ? (
                      <i aria-hidden="true">{r.new !== undefined && r.kind !== "same" ? "+" : " "}</i>
                    ) : (
                      <button
                        type="button"
                        className={selected?.side === "new" && selected.line === r.right ? "selected" : ""}
                        onClick={() => choose("new", r.right)}
                        disabled={!r.right}
                        aria-label={`新版本第 ${r.right || 0} 行`}
                      >
                        {r.right || ""}
                      </button>
                    )}
                    <code>
                      <Inline oldText={r.old} newText={r.new} side="new" />
                    </code>
                  </div>
                </div>
              );
            }
            const r = row as UnifiedRow;
            return (
              <div
                className={`hu-review-unified-row ${r.kind} ${changed[cursor] === index ? "hu-review-current" : ""}`}
                data-review-row={index}
                key={index}
              >
                {comparison ? null : (
                  <button
                    type="button"
                    onClick={() => choose(r.kind === "remove" ? "old" : "new", r.kind === "remove" ? r.left : r.right)}
                    aria-label={`差异第 ${r.right || r.left} 行`}
                  >
                    <span>{r.left || ""}</span>
                    <span>{r.right || ""}</span>
                  </button>
                )}
                <i>{r.kind === "add" ? "+" : r.kind === "remove" ? "−" : " "}</i>
                <code>{r.text || " "}</code>
              </div>
            );
          })}
        </div>
      )}
      {comparison ? null : (
        <footer className="hu-review-footer">
          <span>
            {selected
              ? `${selected.side === "old" ? "旧" : "新"}版本 · 第 ${selected.line} 行`
              : "选择行号定位审查位置"}
            {cursor >= 0 && changed.length ? ` · 更改 ${cursor + 1}/${changed.length}` : ""}
          </span>
          <div className="hu-flex-fill" />
          <CopyFeedbackButton
            label="复制补丁"
            text="复制补丁"
            value={patch}
            writeText={writeClipboard}
            disabled={!!error}
            successMessage="已复制补丁。"
          />
          <Button
            icon={Download}
            disabled={!!error}
            onClick={() => save(`${path.replaceAll("/", "_")}.patch`, patch())}
          >
            导出补丁
          </Button>
        </footer>
      )}
    </section>
  );
}
/** 已有 Git 补丁提供统一视图，保留 hunk 标记与文件状态。 */
export function ReviewPatch({ patch, label = "Git 差异" }: { patch: string; label?: string }) {
  let inHunk = false;
  const rows = patch.split("\n").map((line) => {
    if (line.startsWith("diff --git ")) inHunk = false;
    if (line.startsWith("@@ ")) inHunk = true;
    const kind = inHunk && line.startsWith("+") ? "add" : inHunk && line.startsWith("-") ? "remove" : "same";
    return { kind, line };
  });
  return (
    <section className="hu-review-diff" aria-label={label}>
      <div className="hu-review-body">
        <div className="hu-review-column-labels">
          <span>统一差异 · − 删除 / + 新增</span>
        </div>
        {rows.map(({ kind, line }, index) => (
          <div key={index} className={`hu-review-unified-row ${kind}`}>
            <span aria-hidden="true" />
            <i>{kind === "add" ? "+" : kind === "remove" ? "−" : " "}</i>
            <code>{kind === "same" ? line || " " : line.slice(1) || " "}</code>
          </div>
        ))}
      </div>
    </section>
  );
}
