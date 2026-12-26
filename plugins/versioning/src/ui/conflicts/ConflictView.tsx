import { Disclosure, Badge, Banner, Button, Dialog, EmptyState, useCrossfadePaneActive } from "@huhu/ui";
import { ReviewDiff } from "@huhu/ui/review";
import { ContentButton } from "@huhu/ui/controls";
import { useCapability, useEngine } from "@huhu/workbench";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { t } from "../i18n.js";
import { useCall } from "../useCall.js";
import { VersioningLoading } from "../VersioningLoading.js";

type Choice = "ours" | "theirs" | "both" | { custom: string };
type WholePick = "ours" | "theirs" | "delete";
interface Listing {
  conflict: { id: string; files: { path: string; kind: "blocks" | "whole"; blocks: number; reason?: string }[] } | null;
}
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

export function ConflictView(props: { onBack: () => void }) {
  const engine = useEngine();
  return <ConflictSessionView key={JSON.stringify([engine.vaultId, engine.connectionGeneration])} {...props} />;
}

function ConflictSessionView({ onBack }: { onBack: () => void }) {
  const call = useCall();
  const activePane = useCrossfadePaneActive();
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const blocked = vault.isError || vault.data?.readOnly !== false;
  const fileProgressId = useId();
  const list = useCapability<Listing>("conflicts.list", {});
  const [sel, setSel] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Record<string, (Choice | undefined)[]>>({});
  const [whole, setWhole] = useState<Record<string, WholePick | undefined>>({});
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ sessionId: string; tone: "ok" | "error" | "stale"; text: string } | null>(
    null,
  );

  async function resync() {
    if (blocked || busy) return;
    setBusy(true);
    setMessage(null);
    await call("sync.run", { mode: "sync" });
    setBusy(false);
    setBlocks({});
    setWhole({});
    setSel(null);
  }

  const conflict = list.data?.conflict ?? null;
  const conflictId = conflict?.id;
  const activeConflictId = useRef(conflictId);
  const files = conflict?.files ?? [];
  const current = files.find((f) => f.path === sel) ?? files[0];
  const activeFile = useRef(current?.path);
  useLayoutEffect(() => {
    activeConflictId.current = conflictId;
    activeFile.current = current?.path;
    return () => {
      activeFile.current = undefined;
    };
  }, [conflictId, current?.path]);
  const msg = message && (!conflictId || message.sessionId === conflictId) ? message : null;
  const [trackedConflict, setTrackedConflict] = useState(conflictId);
  if (conflictId !== trackedConflict) {
    setTrackedConflict(conflictId);
    setBlocks({});
    setWhole({});
    setSel(null);
    setConfirmDelete(false);
  }
  if (list.isError)
    return (
      <div role="alert" className="version-status-danger" data-testid="conflict-load-error">
        {list.error instanceof Error ? list.error.message : String(list.error)}
        <Button onClick={() => void list.refetch()}>重试读取</Button>
        <Button onClick={onBack}>{t.conflicts.back}</Button>
      </div>
    );
  if (!list.data) return <VersioningLoading label="正在读取同步冲突" />;
  if (!conflict) {
    return (
      <div data-testid="conflict-view">
        {msg ? (
          <div role={msg.tone === "error" ? "alert" : "status"} data-testid="conflict-message">
            {msg.text}
          </div>
        ) : null}
        <EmptyState
          title={t.conflicts.none}
          action={
            <div className="hu-row">
              {msg?.tone === "stale" ? (
                <Button
                  variant="primary"
                  disabled={blocked || busy}
                  onClick={() => void resync()}
                  data-testid="conflict-resync"
                >
                  {t.conflicts.resync}
                </Button>
              ) : null}
              <Button onClick={onBack}>{t.conflicts.back}</Button>
            </div>
          }
        />
      </div>
    );
  }
  const freshView = activePane && list.isSuccess && !list.isError && !list.isFetching;
  const canBatch = freshView && vault.isSuccess && !vault.isFetching && !blocked && !busy && msg?.tone !== "stale";
  const total = files.reduce((n, f) => n + (f.kind === "blocks" ? f.blocks : 1), 0);
  const resolvedCount = (f: (typeof files)[number]) =>
    f.kind === "blocks"
      ? (blocks[f.path] ?? []).filter((choice) => choice !== undefined).length
      : Number(whole[f.path] !== undefined);
  const done = files.reduce((n, f) => n + resolvedCount(f), 0);
  const complete = done === total && total > 0;
  const deleting = files.filter((file) => file.kind === "whole" && whole[file.path] === "delete");

  async function apply() {
    if (blocked || !conflictId || busy || msg?.tone === "stale") return;
    setBusy(true);
    setMessage(null);
    const resolutions = files.map((f) =>
      f.kind === "blocks"
        ? { path: f.path, blocks: Array.from({ length: f.blocks }, (_, i) => (blocks[f.path] ?? [])[i] as Choice) }
        : { path: f.path, whole: whole[f.path] as WholePick },
    );
    const r = await call<{ commit: string; pushed: boolean; syncError?: string }>("conflicts.resolve", {
      sessionId: conflictId,
      resolutions,
    });
    setBusy(false);
    if (r.ok) {
      if (activeConflictId.current === conflictId) {
        setConfirmDelete(false);
        setBlocks({});
        setWhole({});
        setSel(null);
      }
      setMessage({
        sessionId: conflictId,
        tone: "ok",
        text: `${t.conflicts.resolved}${r.data.pushed ? t.conflicts.pushed : ""}${r.data.syncError ? t.conflicts.syncFailed(r.data.syncError) : ""}`,
      });
    } else if (r.code === "VERSION_CONFLICT")
      setMessage({ sessionId: conflictId, tone: "stale", text: t.conflicts.stale });
    else setMessage({ sessionId: conflictId, tone: "error", text: r.message });
  }

  async function cancel() {
    if (blocked || !conflictId || busy) return;
    setBusy(true);
    const r = await call("conflicts.cancel", {});
    setBusy(false);
    if (r.ok) {
      if (activeConflictId.current === conflictId) {
        setBlocks({});
        setWhole({});
        setSel(null);
      }
      setMessage({ sessionId: conflictId, tone: "ok", text: t.conflicts.cancelled });
    }
  }

  return (
    <div className="version-conflict-view version-diff-surface" data-testid="conflict-view">
      <Button variant="ghost" onClick={onBack}>
        {t.conflicts.back}
      </Button>
      <h1>{t.conflicts.title}</h1>
      {msg ? (
        <Banner
          tone={msg.tone === "ok" ? "blue" : msg.tone === "stale" ? "warning" : "danger"}
          action={
            msg.tone === "stale" ? (
              <Button disabled={blocked || busy} onClick={() => void resync()} data-testid="conflict-resync">
                {t.conflicts.resync}
              </Button>
            ) : undefined
          }
        >
          <span data-testid="conflict-message">{msg.text}</span>
        </Banner>
      ) : null}
      <div className="version-conflict-files" role="group" aria-label={t.conflicts.files}>
        {files.map((f, index) => {
          const count = resolvedCount(f);
          const total = f.kind === "blocks" ? f.blocks : 1;
          return (
            <ContentButton
              key={f.path}
              variant="navigation"
              aria-label={f.path}
              aria-describedby={`${fileProgressId}-${index}`}
              aria-current={f.path === current?.path}
              data-testid="conflict-file"
              onClick={() => setSel(f.path)}
            >
              <span className="version-conflict-file">
                <span>{f.path}</span>
                <Badge tone={count === total ? "success" : "neutral"}>
                  <span id={`${fileProgressId}-${index}`}>
                    {count}/{total}
                  </span>
                </Badge>
              </span>
            </ContentButton>
          );
        })}
      </div>
      {current ? (
        <FileBody
          key={`${conflict.id}:${current.path}`}
          path={current.path}
          choices={blocks[current.path] ?? []}
          pick={whole[current.path]}
          expectedBlocks={current.kind === "blocks" ? current.blocks : 0}
          allowReview={freshView}
          allowBatch={canBatch && current.kind === "blocks"}
          onBatch={(indexes, pick) => {
            const stillCurrent = () => activeConflictId.current === conflict.id && activeFile.current === current.path;
            if (
              !canBatch ||
              current.kind !== "blocks" ||
              !stillCurrent() ||
              !indexes.length ||
              indexes.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= current.blocks)
            )
              return;
            setBlocks((b) => {
              if (!stillCurrent()) return b;
              const next = [...(b[current.path] ?? [])];
              // A later individual/manual choice always wins over this batch draft.
              for (const i of indexes) if (next[i] === undefined) next[i] = pick;
              return { ...b, [current.path]: next };
            });
          }}
          onChoice={(i, c) =>
            setBlocks((b) => {
              const next = [...(b[current.path] ?? [])];
              next[i] = c;
              return { ...b, [current.path]: next };
            })
          }
          onPick={(p) => setWhole((w) => ({ ...w, [current.path]: p }))}
        />
      ) : null}
      <div className="hu-row">
        <span data-testid="conflict-progress" role="status">
          {t.conflicts.progress(done, total)}
        </span>
        <Button
          variant="primary"
          disabled={blocked || !complete || busy || msg?.tone === "stale"}
          loading={busy}
          onClick={() => (deleting.length ? setConfirmDelete(true) : void apply())}
          data-testid="conflict-apply"
        >
          {busy ? t.conflicts.applying : t.conflicts.apply}
        </Button>
        <Button disabled={blocked || busy} onClick={() => void cancel()} data-testid="conflict-cancel">
          {t.conflicts.cancel}
        </Button>
        <span>{t.conflicts.cancelNote}</span>
      </div>
      <Dialog
        open={confirmDelete}
        title="删除这些冲突文件？"
        initialFocusRef={cancelDelete}
        busy={busy}
        error={msg?.tone === "error" || msg?.tone === "stale" ? msg.text : null}
        onClose={() => setConfirmDelete(false)}
        actions={
          <>
            <Button ref={cancelDelete} disabled={busy} onClick={() => setConfirmDelete(false)}>
              取消
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={blocked || msg?.tone === "stale"}
              onClick={() => void apply()}
            >
              删除并同步
            </Button>
          </>
        }
      >
        <ul>
          {deleting.map(({ path }) => (
            <li key={path}>{path}</li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}

function FileBody({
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
