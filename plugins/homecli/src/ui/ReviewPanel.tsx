import { Badge, Button, Dialog, EmptyState } from "@huhu/ui";
import { ChangeFileTree } from "@huhu/ui/file-tree";
import { type TerminalControl } from "@huhu/ui/terminal";
import { useEngine } from "@huhu/workbench";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { t } from "./i18n.js";

interface DiffLine {
  kind: "ctx" | "add" | "del";
  oldLine: number | null;
  newLine: number | null;
  text: string;
  noNewline?: boolean;
}
interface Hunk {
  header: string;
  lines: DiffLine[];
}
interface RFile {
  path: string;
  oldPath: string | null;
  status: "added" | "modified" | "deleted" | "renamed" | "untracked";
  binary: boolean;
  additions: number;
  deletions: number;
  tooLarge: boolean;
  hunks: Hunk[];
}
interface Diff {
  isRepo: boolean;
  hasHead: boolean;
  truncated: boolean;
  files: RFile[];
}
interface Comment {
  id: string;
  path: string;
  side: "old" | "new";
  line: number;
  text: string;
  sentAt: string | null;
  sending?: boolean;
}

/** 变更审查：工作树相对 HEAD 的差异（含未跟踪文件）；在行上加意见；把未发送的意见写回会话终端。 */
export function ReviewPanel({
  spaceId,
  spaceRevision,
  checkoutRoot,
  sessionId,
  running,
  provider,
  control,
  onCommentCount,
}: {
  spaceId: string;
  spaceRevision: number;
  checkoutRoot?: string | undefined;
  sessionId: string;
  running: boolean;
  provider: string;
  control: TerminalControl | undefined;
  onCommentCount?(count: number | undefined): void;
}) {
  const engine = useEngine();
  const [diff, setDiff] = useState<Diff | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ side: "old" | "new"; line: number } | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cancelRemove = useRef<HTMLButtonElement>(null);
  const [removing, setRemoving] = useState<Comment>();
  const [preview, setPreview] = useState<string | null>(null);
  const c = t.review;

  const load = useCallback(async () => {
    setError(null);
    try {
      setDiff(await engine.call<Diff>("homecli.workspaces.review.diff", { spaceId, spaceRevision, checkoutRoot }));
      const currentComments = await engine.call<Comment[]>("homecli.workspaces.review.comments", { sessionId });
      setComments(currentComments);
      onCommentCount?.(currentComments.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [engine, spaceId, spaceRevision, checkoutRoot, sessionId, onCommentCount]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setError(null);
    setNote(null);
    setBusy(true);
    try {
      await fn();
      if (ok) setNote(ok);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (error && !diff)
    return (
      <div role="alert" className="hu-overdue" data-testid="review-panel">
        {error}
      </div>
    );
  if (!diff) return <p data-testid="review-panel">…</p>;
  if (!diff.isRepo)
    return (
      <section data-testid="review-panel" aria-label={c.title}>
        <EmptyState title={c.notRepo} />
      </section>
    );
  const file = diff.files.find((f) => f.path === sel) ?? diff.files[0] ?? null;
  const pending = comments.filter((x) => x.sentAt === null && !x.sending);
  const unknown = comments.filter((x) => x.sending);
  const forFile = (side: "old" | "new", line: number) =>
    comments.filter((x) => x.path === file?.path && x.side === side && x.line === line);
  const statusLabel: Record<RFile["status"], string> = c.status;

  return (
    <section data-testid="review-panel" aria-label={c.title}>
      <h2>{c.title}</h2>
      {!diff.hasHead ? <p>{c.noHead}</p> : null}
      {diff.truncated ? <p role="status">{c.truncated}</p> : null}
      {error ? (
        <div role="alert" className="hu-overdue">
          {error}
        </div>
      ) : null}
      {note ? (
        <div role="status" data-testid="review-note">
          {note}
        </div>
      ) : null}
      <div className="hu-row">
        <Button onClick={() => void load()}>{c.refresh}</Button>
        <Button
          variant="primary"
          disabled={busy || pending.length === 0 || !running || !control?.canInput}
          data-testid="review-send"
          onClick={() =>
            void act(async () => {
              const r = await engine.call<{ text: string }>(
                "homecli.workspaces.review.send",
                { sessionId, dryRun: true },
                { write: true },
              );
              setPreview(r.text);
            })
          }
        >
          {c.send(pending.length)}
        </Button>
        {!running ? (
          <span>{c.notRunning}</span>
        ) : pending.length > 0 && !control?.canInput ? (
          <span>{c.noInputControl}</span>
        ) : null}
      </div>
      {preview !== null ? (
        <div role="alertdialog" aria-label={c.confirmTitle} data-testid="review-confirm">
          <p>{c.confirmBody}</p>
          {provider === "shell" ? (
            <p className="hu-overdue" data-testid="review-shell-warning">
              {c.shellWarning}
            </p>
          ) : null}
          <pre data-testid="review-preview" style={{ whiteSpace: "pre-wrap" }}>
            {preview}
          </pre>
          <Button
            variant="primary"
            disabled={busy || !running || !control?.canInput}
            data-testid="review-confirm-yes"
            onClick={() => {
              if (!control?.canInput) return;
              void act(async () => {
                const r = await engine.call<{ sent: number }>(
                  "homecli.workspaces.review.send",
                  { sessionId, controlId: control.id },
                  { write: true },
                );
                setPreview(null);
                setNote(c.sent(r.sent));
              });
            }}
          >
            {c.confirmSend}
          </Button>
          <Button onClick={() => setPreview(null)}>{c.cancel}</Button>
        </div>
      ) : null}
      {unknown.length > 0 ? (
        <p className="hu-overdue" role="status" data-testid="review-unknown">
          {c.unknown(unknown.length)}{" "}
          <Button
            disabled={busy || !running || !control}
            onClick={() => {
              if (!control) return;
              void act(async () => {
                await engine.call(
                  "homecli.workspaces.review.send",
                  { sessionId, controlId: control.id, commentIds: unknown.map((x) => x.id) },
                  { write: true },
                );
              });
            }}
          >
            {c.resend}
          </Button>
        </p>
      ) : null}
      {diff.files.length === 0 ? (
        <EmptyState title={c.clean} />
      ) : (
        <div className="hu-stack">
          <ChangeFileTree
            title={c.files}
            files={diff.files.map((entry) => ({
              id: entry.path,
              path: entry.path,
              oldPath: entry.oldPath,
              status: entry.status,
              statusLabel: statusLabel[entry.status],
              detail: entry.binary ? "二进制" : `+${entry.additions} −${entry.deletions}`,
            }))}
            selected={file?.path}
            onSelect={(path) => {
              setSel(path);
              setDraft(null);
            }}
          />
          <div>
            {file ? (
              <>
                <h3 data-testid="review-file-title">{file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}</h3>
                {file.binary ? (
                  <p>{c.binary}</p>
                ) : file.tooLarge ? (
                  <p>{c.tooLarge}</p>
                ) : file.hunks.length === 0 ? (
                  <p>{c.noChanges}</p>
                ) : (
                  file.hunks.map((h, hi) => (
                    <table key={hi} aria-label={h.header} className="homecli-review-diff">
                      <caption style={{ textAlign: "left" }}>{h.header}</caption>
                      <thead>
                        <tr>
                          <th scope="col">{c.oldCol}</th>
                          <th scope="col">{c.newCol}</th>
                          <th scope="col">{c.commentCol}</th>
                          <th scope="col">{c.contentCol}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {h.lines.map((l, li) => {
                          const side: "old" | "new" = l.kind === "del" ? "old" : "new";
                          const n = side === "old" ? l.oldLine : l.newLine;
                          const here = n === null ? [] : forFile(side, n);
                          return (
                            <Fragment key={`${hi}-${li}`}>
                              <tr data-testid="diff-line" data-kind={l.kind}>
                                <td className="homecli-review-line-number">{l.oldLine ?? ""}</td>
                                <td className="homecli-review-line-number">{l.newLine ?? ""}</td>
                                <td style={{ width: "1.5rem" }}>
                                  {n !== null ? (
                                    <Button
                                      controlSize="micro"
                                      variant="ghost"
                                      type="button"
                                      aria-label={c.addAt(file.path, side === "new" ? c.newSide : c.oldSide, n)}
                                      data-testid="diff-comment-btn"
                                      onClick={() => {
                                        setDraft({ side, line: n });
                                        setText("");
                                      }}
                                    >
                                      ＋
                                    </Button>
                                  ) : null}
                                </td>
                                <td style={{ whiteSpace: "pre-wrap" }}>
                                  {l.kind === "add" ? "+" : l.kind === "del" ? "−" : " "}
                                  {l.text}
                                  {l.noNewline ? <em> {c.noNewline}</em> : null}
                                </td>
                              </tr>
                              {here.map((x) => (
                                <tr key={x.id} data-testid="review-comment">
                                  <td colSpan={4}>
                                    <span>
                                      <span aria-hidden="true">💬 </span>
                                      {x.text}
                                    </span>{" "}
                                    <Badge tone={x.sentAt ? "success" : "neutral"}>
                                      {x.sentAt ? c.sentBadge : x.sending ? c.sendingBadge : c.pendingBadge}
                                    </Badge>
                                    <Button
                                      variant="ghost"
                                      aria-label={c.deleteComment(x.text)}
                                      onClick={() => {
                                        setError(null);
                                        setRemoving(x);
                                      }}
                                    >
                                      ×
                                    </Button>
                                  </td>
                                </tr>
                              ))}
                              {draft && draft.side === side && draft.line === n ? (
                                <tr key={`d-${hi}-${li}`}>
                                  <td colSpan={4}>
                                    <form
                                      className="hu-form"
                                      onSubmit={(ev) => {
                                        ev.preventDefault();
                                        if (text.trim())
                                          void act(async () => {
                                            await engine.call(
                                              "homecli.workspaces.review.comment.add",
                                              { sessionId, path: file.path, side, line: n, text },
                                              { write: true },
                                            );
                                            setDraft(null);
                                            setText("");
                                          });
                                      }}
                                    >
                                      <input
                                        className="hu-input"
                                        autoFocus
                                        aria-label={c.commentLabel}
                                        data-testid="review-comment-input"
                                        value={text}
                                        maxLength={2000}
                                        onChange={(ev) => setText(ev.target.value)}
                                        onKeyDown={(ev) => {
                                          if (ev.key === "Escape") setDraft(null);
                                        }}
                                      />
                                      <Button
                                        type="submit"
                                        disabled={!text.trim() || busy}
                                        data-testid="review-comment-save"
                                      >
                                        {c.addComment}
                                      </Button>
                                      <Button type="button" onClick={() => setDraft(null)}>
                                        {c.cancel}
                                      </Button>
                                    </form>
                                  </td>
                                </tr>
                              ) : null}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  ))
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
      <Dialog
        open={Boolean(removing)}
        busy={busy}
        title="删除审查意见？"
        initialFocusRef={cancelRemove}
        error={error}
        onClose={() => setRemoving(undefined)}
        actions={
          <>
            <Button ref={cancelRemove} disabled={busy} onClick={() => setRemoving(undefined)}>
              {c.cancel}
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => {
                if (!removing) return;
                void act(async () => {
                  await engine.call(
                    "homecli.workspaces.review.comment.delete",
                    { sessionId, commentId: removing.id },
                    { write: true },
                  );
                  setRemoving(undefined);
                });
              }}
            >
              删除意见
            </Button>
          </>
        }
      >
        <p>{removing?.text}</p>
      </Dialog>
    </section>
  );
}
