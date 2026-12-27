import { replaceBody, splitDocument } from "@huhu/vault/markdown";
import type { RichEditorPort } from "@huhu/editor/rich";
import { useReferenceIndex } from "@huhu/workbench";
import { Suspense, lazy, useCallback, useRef } from "react";
import type { DocumentSession } from "../documents/DocumentSession.js";
import { useKnowledgeEditorLocale } from "../useKnowledgeLocale.js";
import { a } from "./i18n.js";
import { message } from "./archive-view-lifecycle.js";

// 档案正文用紧凑 OK 编辑器，按需加载：档案首屏不带编辑器闭包
const CompactInput = lazy(() => import("@huhu/editor/rich").then((m) => ({ default: m.CompactMarkdownInput })));
const CompactView = lazy(() => import("@huhu/editor/rich").then((m) => ({ default: m.CompactMarkdownView })));

/** 只编辑正文，整个文件仍由共享会话负责版本、草稿和串行保存。 */
export function ArchiveBodyEditor({
  path,
  session,
  text,
  readOnly,
}: {
  path: string;
  session: DocumentSession;
  text: string;
  readOnly: boolean;
}) {
  const refs = useReferenceIndex();
  const locale = useKnowledgeEditorLocale();
  const document = {
    id: `archive:${path}`,
    value: splitDocument(text).body.replace(/^\r?\n/, ""),
    pages: refs.pages,
    locale,
  };
  const port = useRef<RichEditorPort | null>(null);
  const detach = useRef<(() => void) | undefined>(undefined);
  const onPort = useCallback(
    (editor: RichEditorPort | null) => {
      detach.current?.();
      port.current = editor;
      detach.current = editor ? session.attachDrainer(() => editor.flush(), editor) : undefined;
    },
    [session],
  );
  return (
    <div
      className="notes-archive-body"
      data-testid="archive-body"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          void port.current?.flush().catch((error: unknown) => session.setError(message(error)));
        }
      }}
    >
      <Suspense fallback={null}>
        {readOnly ? (
          <CompactView {...document} />
        ) : (
          <CompactInput
            {...document}
            referenceSearch={refs.search}
            placeholder={a.body}
            onPort={onPort}
            onChange={(body) => {
              const current = session.currentText();
              const leading = /^\r?\n/.exec(splitDocument(current).body)?.[0] ?? "";
              session.setText(replaceBody(current, leading + body));
            }}
          />
        )}
      </Suspense>
    </div>
  );
}
