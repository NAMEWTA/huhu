import { PlainTextEditor, diagnoseJson, detectPlainFormat, lineSeparatorFor, type PlainTextEditorHandle } from "@huhu/editor";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Banner, Button, Dialog, ReviewDiff, useRetainedValue } from "@huhu/ui";
import { useWorkbenchTimeZone, host, useCapability } from "@huhu/workbench";
import { Braces, Save } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDocumentSession } from "../documents/useDocumentSession.js";
import { unsupportedEncoding } from "../../shared/text-encoding.js";
import { EncodingConversion, type TextEncodingInfo } from "./EncodingConversion.js";
import { FileToolbar } from "./FileChrome.js";
import { v } from "./strings.js";

/**
 * `.txt` / `.json` / 其它文本文件的编辑视图（F01 / F02）。
 * 内容由 `DocumentSession` 持有（保存 / 冲突 / 草稿 / flush 与笔记同一套），编辑器是 `PlainTextEditor`（CM6，不绑 Y）；
 * JSON 的格式化只在点按钮时发生，保存路径永不重写内容。读取前先按字节确认是有效 UTF-8 文本，否则只读元信息，不会被当 UTF-8 覆盖。
 */
export function TextFileView({ path, language, toolbarLead, sidecar }: { path: string; language: "text" | "json"; toolbarLead?: ReactNode | undefined; sidecar?: ((text: string) => ReactNode) | undefined }) {
  const probe = useCapability<TextEncodingInfo>("notes.textEncoding", { path });
  const [failedConversion, setFailedConversion] = useState<{ path: string; message: string } | null>(null);
  if (probe.data?.state === "ok")
    return (
      <>
        {failedConversion?.path === path ? (
          <p role="alert" className="hu-field-error">
            {failedConversion.message}
          </p>
        ) : null}
        <TextEditorBody path={path} language={language} toolbarLead={toolbarLead} sidecar={sidecar} />
      </>
    );
  return (
    <>
      <FileToolbar path={path}>{toolbarLead}</FileToolbar>
      <div className="hu-empty-state" style={{ margin: "auto" }} data-testid="file-unreadable">
        {probe.data?.encodings.length ? (
          <EncodingConversion
            key={path}
            path={path}
            onConverted={() => {
              setFailedConversion(null);
              void probe.refetch();
            }}
            onConversionError={(message) => setFailedConversion({ path, message })}
          />
        ) : null}
        {probe.data?.state === "binary" && !probe.data.encodings.length ? <p className="hu-hint-text">{v.binary}</p> : null}
        {probe.error ? <p className="hu-field-error">{probe.error.message}</p> : null}
        {probe.isPending ? <p className="hu-hint-text">{v.reading}</p> : null}
      </div>
    </>
  );
}

function TextEditorBody({ path, language, toolbarLead, sidecar }: { path: string; language: "text" | "json"; toolbarLead?: ReactNode | undefined; sidecar?: ((text: string) => ReactNode) | undefined }) {
  const { zone } = useWorkbenchTimeZone();
  const settings = useCapability<{ editor: { autosave: boolean } }>("settings.get", {});
  const autosave = settings.data?.editor.autosave !== false;
  const { session, snap } = useDocumentSession(path, autosave);
  const editor = useRef<PlainTextEditorHandle>(null);
  const [note, setNote] = useState<string | null>(null);
  const [diffOf, setDiffOf] = useState<string | null>(null);
  const presentedDiff = useRetainedValue(diffOf);
  const [confirmReload, setConfirmReload] = useState(false);
  const loaded = snap.loaded;
  const text = snap.text;
  const state = snap.state === "error" ? "dirty" : snap.state;

  // 结构诊断：JSON 才有；空文件不报错
  const diag = language === "json" && loaded && text.trim() !== "" ? diagnoseJson(text) : null;
  const eol = lineSeparatorFor(detectPlainFormat(text).eol);
  const readOnly = !eol.editable || snap.flushError === unsupportedEncoding;

  useEffect(() => setNote(null), [path]);

  const onChange = (next: string) => {
    if (!session || next === session.currentText()) return;
    session.setText(next, "plain");
  };
  const viewDiff = async () => {
    if (!session) return;
    try {
      setDiffOf(await session.readDisk());
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) session.setError(String(error));
    }
  };
  const save = () => (session ? session.save() : Promise.resolve(false));
  const format = () => {
    const r = editor.current?.formatJson();
    if (!r) return;
    setNote(r.ok ? v.formatDone : v.formatFailed(r.message));
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }} data-testid="file-text-view">
      {snap.flushError === unsupportedEncoding ? <EncodingConversion path={path} onConverted={() => session?.notifyExternalChange()} /> : null}
      <FileToolbar path={path}>
        {toolbarLead}
        {language === "json" ? (
          <Button icon={Braces} title={v.formatHint} aria-label={v.format} data-testid="file-format-json" disabled={!loaded || readOnly || diag?.ok === false} onClick={format}>
            <span className="notes-file-action-label">{v.format}</span>
          </Button>
        ) : null}
      </FileToolbar>
      {state === "conflict" && session ? (
        <Banner
          tone="danger"
          action={
            confirmReload ? (
              <>
                <Button variant="danger" onClick={() => (setConfirmReload(false), void session.discardEditsAndReload())}>
                  {v.reload}
                </Button>
                <Button onClick={() => setConfirmReload(false)}>取消</Button>
              </>
            ) : (
              <>
                {snap.hasUnsaved ? (
                  <>
                    <Button
                      variant="primary"
                      data-testid="note-merge"
                      onClick={() => {
                        void session.merge().then((conflicts) => {
                          if (conflicts > 0) void viewDiff();
                        });
                      }}
                    >
                      {v.merge}
                    </Button>
                    <Button data-testid="note-view-diff" onClick={() => void viewDiff()}>
                      {v.viewDiff}
                    </Button>
                    <Button data-testid="note-keep-mine" onClick={() => void session.keepMine()}>
                      {v.keepMine}
                    </Button>
                  </>
                ) : null}
                <Button onClick={() => (snap.hasUnsaved ? setConfirmReload(true) : void session.load())}>{v.reload}</Button>
              </>
            )
          }
        >
          {v.conflict}
        </Banner>
      ) : null}
      {presentedDiff !== null ? (
        <Dialog open={diffOf !== null} wide title={v.diffTitle} onClose={() => setDiffOf(null)} testId="note-diff-dialog" actions={<Button onClick={() => setDiffOf(null)}>{v.close}</Button>}>
          <ReviewDiff before={presentedDiff} after={session?.currentText() ?? ""} path={path} writeClipboard={host()?.copyText} />
        </Dialog>
      ) : null}
      {snap.draft ? (
        <Banner
          tone="blue"
          action={
            <>
              <Button variant="primary" data-testid="note-draft-restore" onClick={() => session?.restoreDraft()}>
                {v.restoreDraft}
              </Button>
              <Button onClick={() => session?.discardDraft()}>{v.discardDraft}</Button>
            </>
          }
        >
          {v.draftFound(formatVaultInstant(snap.draft.savedAt, zone))}
        </Banner>
      ) : null}
      {snap.flushError ? <Banner tone="danger">{v.saveFailed(snap.flushError)}</Banner> : null}
      {readOnly ? (
        <p className="hu-hint-text" role="status" data-testid="file-readonly-note" style={{ margin: "6px 12px" }}>
          {v.mixedEol}
        </p>
      ) : null}
      {diag ? (
        <p className={diag.ok ? "hu-hint-text" : "hu-field-error"} role="status" data-testid="file-diagnostic" style={{ margin: "6px 12px" }}>
          {diag.ok ? v.jsonOk : v.jsonError(diag.message)}
        </p>
      ) : null}
      {note ? (
        <p className="hu-hint-text" role="status" data-testid="file-format-note" style={{ margin: "0 12px 6px" }}>
          {note}
        </p>
      ) : null}
      {sidecar && loaded ? sidecar(text) : null}
      <div style={{ flex: 1, minHeight: 0, display: "flex" }}>
        {loaded ? (
          <PlainTextEditor ref={editor} documentId={`file:${path}`} value={text} language={language} readOnly={readOnly} ariaLabel={v.textLabel(path.split("/").at(-1) ?? path)} onChange={onChange} />
        ) : (
          <p className="hu-hint-text" style={{ margin: 12 }}>
            {v.reading}
          </p>
        )}
      </div>
      <div className="notes-document-status">
        <span aria-hidden className="notes-save-dot" data-save-state={state} />
        <span data-testid="save-state">{state === "saved" ? v.saved : state === "saving" ? v.saving : state === "conflict" ? v.conflictState : v.dirty}</span>
        <span className="hu-flex-fill" />
        {!autosave ? (
          <Button variant="primary" icon={Save} disabled={state !== "dirty"} data-testid="note-save" onClick={() => void save()}>
            {v.save}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
