import { DialogPresence, type DialogPresentation, Button, Dialog } from "@huhu/ui";
import { CapabilityError, useEngine } from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { SshExternalEditorHost } from "../shared/external-editor.js";
import { EDIT_MAX_BYTES, type FileDocument, type FileSession } from "../shared/files.js";

const editable = (text: string) => text.replace(/\r\n|\r/g, "\n");
const externalEditor = () =>
  (globalThis as { huhuHost?: { sshExternalEditor?: SshExternalEditorHost } }).huhuHost?.sshExternalEditor;

export type TextDraft = { base: FileDocument; text: string };

export function RemoteTextEditor({
  presentation,
  session,
  initial,
  onClose,
  onDraft,
  onSaved,
  restored,
  sudoSignal,
  sudoSessionId,
}: {
  session: FileSession;
  initial: FileDocument;
  onClose: () => void;
  onDraft?: (draft: TextDraft) => void;
  onSaved?: () => void;
  restored?: TextDraft | undefined;
  sudoSignal?: AbortSignal;
  sudoSessionId?: string | undefined;
} & { presentation?: DialogPresentation }) {
  const engine = useEngine();
  const field = useRef<HTMLTextAreaElement>(null);
  const external = sudoSignal ? undefined : externalEditor();
  const externalScope = useRef<{ id?: string } | undefined>(undefined);
  const [hasExternalCopy, setHasExternalCopy] = useState(false);
  const formId = useId();
  const [document, setDocument] = useState(restored?.base ?? initial);
  const [draft, setDraft] = useState(restored?.text ?? editable(initial.text));
  const [remote, setRemote] = useState<FileDocument | undefined>(
    restored && restored.base.version !== initial.version ? initial : undefined,
  );
  const [conflict, setConflict] = useState(Boolean(remote));
  const [copyName, setCopyName] = useState<string>();
  const [finding, setFinding] = useState("");
  const [replacement, setReplacement] = useState("");
  const [line, setLine] = useState("");
  const [position, setPosition] = useState(0);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = session.state === "ready";

  useEffect(() => {
    const scope: { id?: string } = {};
    externalScope.current = scope;
    return () => {
      externalScope.current = undefined;
      if (scope.id) void external?.release(scope.id).catch(() => undefined);
    };
  }, [external]);

  async function openExternalCopy() {
    const scope = externalScope.current;
    if (!external || !scope || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const copy = await external.open(document.path.split("/").at(-1) ?? "SSH", draft);
      if (!copy) return;
      if (externalScope.current !== scope) {
        await external.release(copy.id);
        return;
      }
      scope.id = copy.id;
      setHasExternalCopy(true);
      setNote(
        copy.opened
          ? "已打开本机副本。保存外部修改后，可读取副本并回写远端。"
          : "本机副本已保存。系统未能打开编辑器，可手动打开该副本。",
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "无法打开本机副本。");
    } finally {
      setBusy(false);
    }
  }

  async function readExternalCopy() {
    const id = externalScope.current?.id;
    if (!external || !id || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      setDraft(editable(await external.read(id)));
      select(0, 0);
      setNote("已读取本机副本。确认后使用「保存远端文件」回写。");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "无法读取本机副本。");
    } finally {
      setBusy(false);
    }
  }

  function select(start: number, end = start) {
    setPosition(start);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(start, end);
    });
  }

  function find() {
    if (!finding || !field.current) return;
    const next = draft.indexOf(finding, field.current.selectionEnd);
    const found = next >= 0 ? next : draft.indexOf(finding);
    setNote(found < 0 ? "没有匹配正文" : "");
    if (found >= 0) select(found, found + finding.length);
  }

  function replace(start: number, end: number, text: string) {
    setDraft(draft.slice(0, start) + text + draft.slice(end));
    select(start, start + text.length);
  }

  async function save(expectedVersion = document.version) {
    if (busy || !ready) return;
    if (new TextEncoder().encode(draft).byteLength > EDIT_MAX_BYTES) {
      setError("远端文本编辑上限为 1 MiB");
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    try {
      const saved = await engine.call<Omit<FileDocument, "text">>(
        sudoSignal ? "ssh.fileSessions.sudo.save" : "ssh.fileSessions.document.save",
        {
          fileSessionId: session.fileSessionId,
          ...(sudoSessionId && { sudoSessionId }),
          path: document.path,
          text: draft,
          expectedVersion,
        },
        { write: true, ...(sudoSignal && { signal: sudoSignal }) },
      );
      setDocument({ ...saved, text: draft });
      setConflict(false);
      setRemote(undefined);
      setNote("已保存远端文件");
      onSaved?.();
    } catch (error) {
      if (error instanceof CapabilityError && error.code === "VERSION_CONFLICT") setConflict(true);
      if (error instanceof Error) setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveCopy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = copyName?.trim();
    if (!name || name === "." || name === ".." || name.includes("/") || busy || !ready || sudoSignal) return;
    setError("");
    setBusy(true);
    try {
      await engine.call(
        "ssh.sftp.write",
        {
          fileSessionId: session.fileSessionId,
          path: document.path.slice(0, document.path.lastIndexOf("/") + 1) + name,
          text: draft,
          overwrite: false,
        },
        { write: true },
      );
      setCopyName(undefined);
      setNote(`草稿已另存为 ${name}`);
      onSaved?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "无法另存副本。");
    } finally {
      setBusy(false);
    }
  }

  async function compare() {
    setBusy(true);
    setError("");
    try {
      setRemote(
        await engine.call<FileDocument>(
          sudoSignal ? "ssh.fileSessions.sudo.read" : "ssh.fileSessions.document.open",
          { fileSessionId: session.fileSessionId, ...(sudoSessionId && { sudoSessionId }), path: document.path },
          sudoSignal ? { signal: sudoSignal } : {},
        ),
      );
    } catch (error) {
      if (error instanceof Error) setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog
        {...(presentation ?? { open: true })}
        wide
        title={sudoSignal ? "以 sudo 编辑远端文本" : "编辑远端文本"}
        error={error}
        onClose={() => {
          if (!busy) onClose();
        }}
        actions={
          <>
            <Button disabled={busy} onClick={onClose}>
              关闭编辑
            </Button>
            <Button variant="primary" type="submit" form={formId} formNoValidate loading={busy} disabled={!ready}>
              保存远端文件
            </Button>
          </>
        }
      >
        <form
          id={formId}
          className="ssh-workspace-editor"
          aria-label="远端文档编辑"
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
          }}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <p>
            {session.name} · <code>{document.path}</code> · 权限 <code>{document.mode}</code>
          </p>
          {!ready && <p role="status">原连接已断开，草稿可复制</p>}
          {conflict && (
            <p>
              远端文件已变化。可以对照远端版本或先复制草稿。SFTP
              在版本检查与重命名之间仍有竞争窗口，同时编辑时请保存副本。
            </p>
          )}
          {external && (
            <div className="ssh-workspace-controls">
              {hasExternalCopy ? (
                <Button type="button" disabled={busy} onClick={() => void readExternalCopy()}>
                  读取本机副本
                </Button>
              ) : (
                <Button type="button" disabled={busy} onClick={() => void openExternalCopy()}>
                  保存并用外部编辑器打开
                </Button>
              )}
            </div>
          )}
          <div className="ssh-workspace-controls">
            <label>
              查找 <input value={finding} onChange={(event) => setFinding(event.target.value)} />
            </label>
            <Button onClick={find} disabled={!finding}>
              下一个匹配
            </Button>
            <label>
              替换为 <input value={replacement} onChange={(event) => setReplacement(event.target.value)} />
            </label>
            <Button
              disabled={!finding || busy}
              onClick={() => {
                const input = field.current;
                if (!input) return;
                if (draft.slice(input.selectionStart, input.selectionEnd) === finding)
                  replace(input.selectionStart, input.selectionEnd, replacement);
                else find();
              }}
            >
              替换当前匹配
            </Button>
            <label>
              行号 <input type="number" min={1} value={line} onChange={(event) => setLine(event.target.value)} />
            </label>
            <Button
              disabled={!line}
              onClick={() => {
                const row = Number(line);
                const lines = draft.split("\n");
                if (!Number.isInteger(row) || row < 1 || row > lines.length) return setNote("行号超出范围");
                setNote("");
                select(lines.slice(0, row - 1).reduce((offset, text) => offset + text.length + 1, 0));
              }}
            >
              跳到行
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                const input = field.current;
                if (!input) return;
                const { selectionStart, selectionEnd } = input;
                const start = selectionStart === 0 ? 0 : draft.lastIndexOf("\n", selectionStart - 1) + 1;
                // A selection ending at the beginning of the next line excludes that line.
                const lastSelected = selectionEnd > selectionStart ? selectionEnd - 1 : selectionEnd;
                const nextBreak = draft.indexOf("\n", lastSelected);
                const end = nextBreak < 0 ? draft.length : nextBreak;
                replace(
                  start,
                  end,
                  draft
                    .slice(start, end)
                    .split("\n")
                    .map((text) => "  " + text)
                    .join("\n"),
                );
              }}
            >
              缩进选中行
            </Button>
          </div>
          <label>
            正文{" "}
            <textarea
              ref={field}
              className="ssh-file-document mono"
              spellCheck={false}
              readOnly={busy}
              value={draft}
              onSelect={(event) => setPosition(event.currentTarget.selectionStart)}
              onChange={(event) => {
                setDraft(event.target.value);
                setPosition(event.target.selectionStart);
              }}
            />
          </label>
          <p>
            第 {draft.slice(0, position).split("\n").length} 行，共 {draft.split("\n").length} 行
          </p>
          {note && <p role="status">{note}</p>}
          {conflict && (
            <div className="ssh-workspace-controls">
              <Button disabled={!ready || busy} onClick={() => void compare()}>
                读取远端新版本
              </Button>
              {!sudoSignal && (
                <Button
                  disabled={!ready || busy}
                  onClick={() => {
                    setError("");
                    setCopyName((document.path.split("/").at(-1) ?? "draft") + ".copy");
                  }}
                >
                  另存为副本
                </Button>
              )}
              {onDraft && (
                <Button
                  disabled={busy}
                  onClick={() => {
                    onDraft({ base: document, text: draft });
                    onClose();
                  }}
                >
                  保留草稿并关闭
                </Button>
              )}
            </div>
          )}
          {remote && (
            <>
              <label>
                远端新版本 <textarea readOnly className="ssh-file-document mono" value={editable(remote.text)} />
              </label>
              <Button variant="danger" disabled={busy || !ready} onClick={() => void save(remote.version)}>
                覆盖已核对的远端版本
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  setDocument(remote);
                  setDraft(editable(remote.text));
                  setRemote(undefined);
                  setConflict(false);
                  setError("");
                  setPosition(0);
                }}
              >
                丢弃草稿并采用远端版本
              </Button>
            </>
          )}
        </form>
      </Dialog>
      <DialogPresence>
        {(presentation) =>
          copyName !== undefined && (
            <Dialog
              {...presentation}
              title="另存远端副本"
              error={error}
              onClose={() => {
                if (!busy) setCopyName(undefined);
              }}
            >
              <form className="ssh-workspace-editor" onSubmit={(event) => void saveCopy(event)}>
                <label className="hu-field">
                  副本名称{" "}
                  <input
                    required
                    maxLength={255}
                    value={copyName}
                    onChange={(event) => setCopyName(event.currentTarget.value)}
                  />
                </label>
                <Button type="submit" variant="primary" loading={busy}>
                  保存副本
                </Button>
              </form>
            </Dialog>
          )
        }
      </DialogPresence>
    </>
  );
}
