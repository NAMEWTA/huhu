import {
  PlainTextEditor,
  diagnoseJson,
  detectPlainFormat,
  lineSeparatorFor,
  type PlainTextEditorHandle,
} from "@huhu/editor";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Banner, Button, Dialog, extensionOf } from "@huhu/ui";
import { NoteReviewDiff } from "../documents/NoteReviewDiff.js";
import { useConflictComparison } from "../documents/useConflictComparison.js";
import { useWorkbenchTimeZone, host, type VaultMetadata, useCapability } from "@huhu/workbench";
import { Braces, Save } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDocumentSession, useNoteWriteAccess } from "../documents/useDocumentSession.js";
import { MARKDOWN_EXT, unsupportedEncoding } from "../../shared/text-encoding.js";
import { EncodingConversion, type TextEncodingInfo } from "./EncodingConversion.js";
import { FileToolbar } from "./FileChrome.js";
import { n } from "../i18n.js";
import { v } from "./strings.js";

/**
 * `.txt` / `.json` / 其它文本文件的编辑视图（F01 / F02）。
 * 内容由 `DocumentSession` 持有（保存 / 冲突 / 草稿 / flush 与笔记同一套），编辑器是 `PlainTextEditor`（CM6，不绑 Y）；
 * JSON 的格式化只在点按钮时发生，保存路径永不重写内容。读取前先按字节确认是有效 UTF-8 文本，否则只读元信息，不会被当 UTF-8 覆盖。
 */
export function TextFileView({
  path,
  language,
  toolbarLead,
  sidecar,
}: {
  path: string;
  language: "text" | "json";
  toolbarLead?: ReactNode | undefined;
  sidecar?: ((text: string) => ReactNode) | undefined;
}) {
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
        <TextEditorBody key={path} path={path} language={language} toolbarLead={toolbarLead} sidecar={sidecar} />
      </>
    );
  return (
    <>
      <FileToolbar path={path}>{toolbarLead}</FileToolbar>
      <div className="hu-empty-state" style={{ margin: "auto" }} data-testid="file-unreadable">
        {probe.data?.state === "encoding" || probe.data?.encodings.length ? (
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
        {probe.data?.state === "binary" && !probe.data.encodings.length ? (
          <p className="hu-hint-text">{v.binary}</p>
        ) : null}
        {probe.error ? <p className="hu-field-error">{probe.error.message}</p> : null}
        {probe.isPending ? <p className="hu-hint-text">{v.reading}</p> : null}
      </div>
    </>
  );
}

/** The trusted root-tree skill viewer has already checked supported text
 * and local creation provenance. Reuse this exact editor/exit lifecycle
 * without generic encoding, external-open or resource affordances. */
export function AgentsOwnedTextEditor({ path, readOnly }: { path: string; readOnly: boolean }) {
  return (
    <TextEditorBody
      path={path}
      language={path.toLowerCase().endsWith(".json") ? "json" : "text"}
      ownedSource={{ readOnly }}
    />
  );
}

interface TextEditorProps {
  path: string;
  language: "text" | "json";
  toolbarLead?: ReactNode | undefined;
  sidecar?: ((text: string) => ReactNode) | undefined;
  ownedSource?: { readOnly: boolean };
}

function TextEditorBody(props: TextEditorProps) {
  const settings = useCapability<{ editor: { autosave: boolean } }>("settings.get", {});
  const autosave = settings.data?.editor.autosave !== false;
  const binding = useDocumentSession(props.path, autosave, props.ownedSource ? "agents" : "note");
  const bound = { ...props, ...binding, autosave };
  return !props.ownedSource && MARKDOWN_EXT.has(extensionOf(props.path)) ? (
    <MarkdownText {...bound} />
  ) : (
    <OtherText {...bound} />
  );
}

type BoundText = TextEditorProps & ReturnType<typeof useDocumentSession> & { autosave: boolean };

function MarkdownText(props: BoundText) {
  const access = useNoteWriteAccess(props.session);
  return <TextSurface {...props} {...access} />;
}

function OtherText(props: BoundText) {
  const locked = useCapability<VaultMetadata>("vault.info", { view: "metadata" }).data?.readOnly !== false;
  return (
    <TextSurface {...props} notice={locked ? "此资料库以只读方式打开，不能编辑或保存文件。" : ""} retry={undefined} />
  );
}

function TextSurface({
  path,
  language,
  toolbarLead,
  sidecar,
  ownedSource,
  session,
  snap,
  autosave,
  notice,
  retry,
}: BoundText & ReturnType<typeof useNoteWriteAccess>) {
  const { zone } = useWorkbenchTimeZone();
  const editor = useRef<PlainTextEditorHandle>(null);
  const [note, setNote] = useState<string | null>(null);
  const comparison = useConflictComparison(session, path, ownedSource ? "agents:" + language : language, snap);
  const { presentedDiff } = comparison;
  const [confirmReload, setConfirmReload] = useState(false);
  const loaded = snap.loaded;
  const text = snap.text;
  const state = snap.state === "error" ? "dirty" : snap.state;

  // Validate only settled text. A previous document or edit must never supply the format permission.
  const json = language === "json" && loaded && text.trim() !== "" ? text : null;
  const [checked, setChecked] = useState<{ path: string; text: string; diagnosis: ReturnType<typeof diagnoseJson> }>();
  useEffect(() => {
    if (json === null) {
      setChecked(undefined);
      return;
    }
    const timer = setTimeout(() => setChecked({ path, text: json, diagnosis: diagnoseJson(json) }), 250);
    return () => clearTimeout(timer);
  }, [path, json]);
  const diag = checked?.path === path && checked.text === json ? checked.diagnosis : null;
  const eol = lineSeparatorFor(detectPlainFormat(text).eol);
  const vaultReadOnly = !!notice;
  const encodingError = snap.flushError === unsupportedEncoding;
  const sourceReadOnly = ownedSource?.readOnly === true;
  const readOnly = vaultReadOnly || sourceReadOnly || !eol.editable || encodingError;
  const [verifying, setVerifying] = useState(false);
  const canSave = loaded && !readOnly && !snap.writeUnconfirmed && state === "dirty";
  const verify = async () => {
    if (!session || verifying) return;
    comparison.close();
    setVerifying(true);
    try {
      await session.verifyPendingWrite();
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => setNote(null), [path]);

  const onChange = (next: string) => {
    if (readOnly || !session || next === session.currentText()) return;
    session.setText(next, "plain");
  };
  const viewDiff = () => comparison.read((error) => session?.setError(String(error)));
  const save = () => canSave && session?.save();
  const normalize = (ending: string) => {
    if (
      !session ||
      vaultReadOnly ||
      sourceReadOnly ||
      encodingError ||
      snap.writeUnconfirmed ||
      state !== "saved" ||
      session.currentText() !== text
    )
      return;
    session.setText(text.replace(/\r\n?|\n/g, ending), "plain");
  };
  const format = () => {
    const r = editor.current?.formatJson();
    if (!r) return;
    setNote(r.ok ? v.formatDone : v.formatFailed(r.message));
  };

  return (
    <div
      style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}
      data-testid="file-text-view"
      onKeyDownCapture={(event) => {
        if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "s")
          return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.nativeEvent.isComposing && event.keyCode !== 229) void save();
      }}
    >
      {encodingError && !ownedSource ? (
        <EncodingConversion path={path} onConverted={() => session?.notifyExternalChange()} />
      ) : null}
      {ownedSource ? null : (
        <FileToolbar path={path}>
          {toolbarLead}
          {language === "json" ? (
            <Button
              icon={Braces}
              title={v.formatHint}
              aria-label={v.format}
              data-testid="file-format-json"
              disabled={!loaded || readOnly || (json !== null && !diag?.ok)}
              onClick={format}
            >
              <span className="notes-file-action-label">{v.format}</span>
            </Button>
          ) : null}
        </FileToolbar>
      )}
      {(state === "conflict" || snap.writeUnconfirmed) && session ? (
        <Banner
          data-testid="note-save-conflict"
          tone={snap.writeUnconfirmed ? "warning" : "danger"}
          action={
            confirmReload ? (
              <>
                <Button
                  variant="danger"
                  onClick={() => (comparison.close(), setConfirmReload(false), void session.discardEditsAndReload())}
                >
                  {v.reload}
                </Button>
                <Button onClick={() => setConfirmReload(false)}>{n.keepEditing}</Button>
              </>
            ) : (
              <>
                {snap.writeUnconfirmed && (
                  <Button
                    variant="primary"
                    data-testid="note-verify-save"
                    disabled={verifying}
                    onClick={() => void verify()}
                  >
                    {verifying ? n.verifyingSave : n.verifySave}
                  </Button>
                )}
                {state === "conflict" && snap.hasUnsaved ? (
                  <>
                    <Button
                      variant="primary"
                      disabled={readOnly}
                      data-testid="note-merge"
                      onClick={() => {
                        const ticket = comparison.close();
                        void session.merge().then((conflicts) => {
                          if (conflicts > 0 && comparison.isCurrent(ticket)) void viewDiff();
                        });
                      }}
                    >
                      {v.merge}
                    </Button>
                    <Button data-testid="note-view-diff" onClick={() => void viewDiff()}>
                      {v.viewDiff}
                    </Button>
                    <Button
                      disabled={readOnly}
                      data-testid="note-keep-mine"
                      onClick={() => (comparison.close(), void session.keepMine())}
                    >
                      {v.keepMine}
                    </Button>
                  </>
                ) : null}
                {state === "conflict" && (
                  <Button
                    onClick={() => (comparison.close(), snap.hasUnsaved ? setConfirmReload(true) : void session.load())}
                  >
                    {v.reload}
                  </Button>
                )}
              </>
            )
          }
        >
          {confirmReload ? n.discardReloadHint : snap.writeUnconfirmed ? n.saveUnconfirmed : v.conflict}
          {snap.writeUnconfirmed && snap.flushError && <small className="notes-save-detail">{snap.flushError}</small>}
        </Banner>
      ) : null}
      {presentedDiff !== null ? (
        <Dialog
          open={comparison.open}
          wide
          title={v.diffTitle}
          onClose={comparison.close}
          testId="note-diff-dialog"
          actions={<Button onClick={comparison.close}>{v.close}</Button>}
        >
          <NoteReviewDiff
            before={presentedDiff}
            after={session?.currentText() ?? ""}
            path={path}
            writeClipboard={ownedSource ? undefined : host()?.copyText}
          />
        </Dialog>
      ) : null}
      {snap.draft ? (
        <Banner
          tone="blue"
          action={
            <>
              <Button
                variant="primary"
                data-testid="note-draft-restore"
                disabled={vaultReadOnly || sourceReadOnly}
                onClick={() => (comparison.close(), session?.restoreDraft())}
              >
                {v.restoreDraft}
              </Button>
              <Button onClick={() => (comparison.close(), session?.discardDraft())}>{v.discardDraft}</Button>
            </>
          }
        >
          {v.draftFound(formatVaultInstant(snap.draft.savedAt, zone))}
        </Banner>
      ) : null}
      {snap.flushError && !encodingError && !snap.writeUnconfirmed ? (
        <Banner tone="danger">{v.saveFailed(snap.flushError)}</Banner>
      ) : null}
      {notice && (
        <Banner tone="blue" action={retry && <Button onClick={retry}>重试</Button>}>
          {notice}
        </Banner>
      )}
      {!eol.editable && !encodingError && (
        <Banner
          tone="warning"
          data-testid="file-readonly-note"
          action={
            !vaultReadOnly && !sourceReadOnly && !snap.writeUnconfirmed && state === "saved" ? (
              <>
                <Button onClick={() => normalize("\n")}>统一为 LF</Button>
                <Button onClick={() => normalize("\r\n")}>统一为 CRLF</Button>
              </>
            ) : null
          }
        >
          {v.mixedEol}
          {!vaultReadOnly && !sourceReadOnly && autosave && "统一换行后将自动保存。"}
        </Banner>
      )}
      {diag ? (
        <p
          className={diag.ok ? "hu-hint-text" : "hu-field-error"}
          role="status"
          data-testid="file-diagnostic"
          style={{ margin: "6px 12px" }}
        >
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
          <PlainTextEditor
            ref={editor}
            documentId={`file:${path}`}
            value={text}
            language={language}
            readOnly={readOnly}
            ariaLabel={v.textLabel(path.split("/").at(-1) ?? path)}
            onChange={onChange}
          />
        ) : (
          <p className="hu-hint-text" style={{ margin: 12 }}>
            {v.reading}
          </p>
        )}
      </div>
      <div className="notes-document-status">
        <span aria-hidden className="notes-save-dot" data-save-state={snap.writeUnconfirmed ? "conflict" : state} />
        <span data-testid="save-state" role="status">
          {snap.writeUnconfirmed
            ? n.status.unknown
            : state === "saved"
              ? v.saved
              : state === "saving"
                ? v.saving
                : state === "conflict"
                  ? v.conflictState
                  : v.dirty}
        </span>
        <span className="hu-flex-fill" />
        {!autosave || ownedSource ? (
          <Button variant="primary" icon={Save} disabled={!canSave} data-testid="note-save" onClick={() => void save()}>
            {v.save}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
