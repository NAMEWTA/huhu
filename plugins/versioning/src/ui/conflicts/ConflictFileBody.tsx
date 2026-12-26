import { Disclosure, Button } from "@huhu/ui";
import { ReviewDiff } from "@huhu/ui/review";
import { useCapability } from "@huhu/workbench";
import { useLayoutEffect, useRef, useState } from "react";
import { t } from "../i18n.js";
import { VersioningLoading } from "../VersioningLoading.js";

export type Choice = "ours" | "theirs" | "both" | { custom: string };
export type WholePick = "ours" | "theirs" | "delete";
type Seg =
  | { kind: "common"; text: string }
  | { kind: "conflict"; index: number; base: string; ours: string; theirs: string };
interface Side {
  exists: boolean;
  size?: number;
  binary?: boolean;
  preview?: string;
}
type FileView =
  | { path: string; kind: "blocks"; segments: Seg[] }
  | { path: string; kind: "whole"; reason: string; ours: Side; theirs: Side };

const CONTEXT = 3;
export function FileBody({
  path,
  choices,
  pick,
  expectedBlocks,
  allowReview,
  allowBatch,
  onBatch,
  onChoice,
  onPick,
}: {
  path: string;
  choices: (Choice | undefined)[];
  pick: WholePick | undefined;
  expectedBlocks: number;
  allowReview: boolean;
  allowBatch: boolean;
  onBatch: (indexes: number[], pick: "ours" | "theirs") => void;
  onChoice: (i: number, c: Choice) => void;
  onPick: (p: WholePick) => void;
}) {
  const view = useCapability<FileView>("conflicts.read", { path });
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  if (view.isError)
    return (
      <div role="alert" className="version-status-danger">
        {view.error instanceof Error ? view.error.message : String(view.error)}
      </div>
    );
  if (!view.data) return <VersioningLoading label="正在读取冲突内容" />;
  const v = view.data;
  if (v.kind === "whole") {
    const sideText = (s: Side) =>
      !s.exists
        ? t.conflicts.absent
        : s.binary && s.size === undefined
          ? t.conflicts.hidden
          : s.binary
            ? `${t.conflicts.binary}（${t.conflicts.size(s.size ?? 0)}）`
            : (s.preview ?? t.conflicts.size(s.size ?? 0));
    return (
      <div data-testid="conflict-whole">
        <p>
          {t.conflicts.whole}：{v.reason}
        </p>
        <div className="version-conflict-sides">
          <div>
            <strong>{t.conflicts.ours}</strong>
            <pre className="version-conflict-before" data-testid="whole-ours">
              {sideText(v.ours)}
            </pre>
          </div>
          <div>
            <strong>{t.conflicts.theirs}</strong>
            <pre className="version-conflict-after" data-testid="whole-theirs">
              {sideText(v.theirs)}
            </pre>
          </div>
        </div>
        <div role="radiogroup" aria-label={path} className="hu-row">
          {(
            [
              ["ours", v.ours.exists ? t.conflicts.keepOursWhole : t.conflicts.delete],
              ["theirs", v.theirs.exists ? t.conflicts.takeTheirs : t.conflicts.delete],
            ] as const
          ).map(([k, label]) => {
            const selected = v[k].exists ? k : "delete";
            return (
              <Button
                key={k}
                role="radio"
                aria-checked={pick === selected}
                variant={pick === selected ? "primary" : "secondary"}
                data-testid={`whole-pick-${k}`}
                onClick={() => onPick(selected)}
              >
                {label}
              </Button>
            );
          })}
        </div>
      </div>
    );
  }
  const textBlocks = v.segments.filter((s) => s.kind === "conflict");
  const nBlocks = textBlocks.length;
  // The ordinary read must match the listed file and all its actual block
  // identities before we can prepare a batch of local draft choices.
  const exact =
    view.isSuccess &&
    !view.isError &&
    !view.isFetching &&
    v.path === path &&
    nBlocks === expectedBlocks &&
    textBlocks.every((s, i) => s.index === i);
  const pending = exact ? textBlocks.filter((s) => choices[s.index] === undefined).map((s) => s.index) : [];
  return (
    <div data-testid="conflict-blocks">
      <div className="hu-row" role="group" aria-label="当前文件批量选择">
        <span>
          {exact
            ? `未决定 ${pending.length} 个文字块；已选择、手工编辑和其它文件不会改变。`
            : "冲突内容尚未重新确认，暂不能批量选择。"}
        </span>
        <Button
          disabled={!allowBatch || !pending.length}
          data-testid="conflict-batch-ours"
          onClick={() => onBatch(pending, "ours")}
        >
          未决定块采用本地
        </Button>
        <Button
          disabled={!allowBatch || !pending.length}
          data-testid="conflict-batch-theirs"
          onClick={() => onBatch(pending, "theirs")}
        >
          未决定块采用远端
        </Button>
      </div>
      {v.segments.map((s, i) =>
        s.kind === "common" ? (
          <Common key={i} text={s.text} first={i === 0} last={i === v.segments.length - 1} />
        ) : (
          <Block
            key={i}
            seg={s}
            n={nBlocks}
            path={path}
            choice={choices[s.index]}
            onChoice={(c) => onChoice(s.index, c)}
            allowReview={allowReview && exact}
            reviewOpen={reviewIndex === s.index}
            onReviewOpenChange={(open) => setReviewIndex(open ? s.index : null)}
          />
        ),
      )}
    </div>
  );
}

function Common({ text, first, last }: { text: string; first: boolean; last: boolean }) {
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const head = first ? 0 : CONTEXT;
  const tail = last ? 0 : CONTEXT;
  if (lines.length <= head + tail + 1) return <pre>{text}</pre>;
  const hidden = lines.length - head - tail;
  return (
    <pre>
      {lines.slice(0, head).join("")}
      <em>
        {t.conflicts.unchanged(hidden)}
        {"\n"}
      </em>
      {lines.slice(lines.length - tail).join("")}
    </pre>
  );
}

function Block({
  seg,
  n,
  path,
  choice,
  onChoice,
  allowReview,
  reviewOpen,
  onReviewOpenChange,
}: {
  seg: Extract<Seg, { kind: "conflict" }>;
  n: number;
  path: string;
  choice: Choice | undefined;
  onChoice: (c: Choice) => void;
  allowReview: boolean;
  reviewOpen: boolean;
  onReviewOpenChange: (open: boolean) => void;
}) {
  const kind = choice === undefined ? null : typeof choice === "string" ? choice : "custom";
  const [draft, setDraft] = useState(typeof choice === "object" ? choice.custom : seg.ours);
  const editor = useRef<HTMLTextAreaElement>(null);
  const focusEditor = useRef(false);
  useLayoutEffect(() => {
    if (kind !== "custom" || !focusEditor.current) return;
    focusEditor.current = false;
    editor.current?.focus();
  }, [kind]);
  const label = t.conflicts.block(seg.index + 1, n);
  return (
    <fieldset data-testid="conflict-block" aria-label={label}>
      <legend>{label}</legend>
      <Disclosure label={t.conflicts.base}>
        <pre data-testid="block-base">{seg.base}</pre>
      </Disclosure>
      <div className="version-conflict-sides">
        <div>
          <strong>{t.conflicts.ours}</strong>
          <pre className="version-conflict-before" data-testid="block-ours">
            {seg.ours}
          </pre>
        </div>
        <div>
          <strong>{t.conflicts.theirs}</strong>
          <pre className="version-conflict-after" data-testid="block-theirs">
            {seg.theirs}
          </pre>
        </div>
      </div>
      {allowReview ? (
        <Disclosure
          label="比较本地与远端的行和词"
          open={reviewOpen}
          onOpenChange={onReviewOpenChange}
          data-testid="conflict-word-diff"
        >
          {reviewOpen ? (
            <>
              <p>本地 → 远端 · 块内行号 · 仅查看，不改变已选结果。</p>
              <ReviewDiff path={path} before={seg.ours} after={seg.theirs} allowFileExport={false} />
            </>
          ) : null}
        </Disclosure>
      ) : null}
      <div role="radiogroup" aria-label={label} className="hu-row">
        {(
          [
            ["ours", t.conflicts.keepOurs],
            ["theirs", t.conflicts.takeTheirs],
            ["both", t.conflicts.both],
          ] as const
        ).map(([k, text]) => (
          <Button
            key={k}
            role="radio"
            aria-checked={kind === k}
            variant={kind === k ? "primary" : "secondary"}
            data-testid={`block-pick-${k}`}
            onClick={() => onChoice(k)}
          >
            {text}
          </Button>
        ))}
        <Button
          role="radio"
          aria-checked={kind === "custom"}
          variant={kind === "custom" ? "primary" : "secondary"}
          data-testid="block-pick-custom"
          onClick={() => {
            if (editor.current) editor.current.focus();
            else {
              focusEditor.current = true;
              onChoice({ custom: draft });
            }
          }}
        >
          {t.conflicts.edit}
        </Button>
      </div>
      {kind === "custom" ? (
        <textarea
          ref={editor}
          className="hu-input"
          aria-label={t.conflicts.customLabel}
          data-testid="block-custom-text"
          rows={Math.min(12, Math.max(3, draft.split("\n").length + 1))}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            onChoice({ custom: e.target.value });
          }}
        />
      ) : null}
    </fieldset>
  );
}
