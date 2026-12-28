import { codeMirrorView } from "./codemirror-view";

type SourceCode = typeof import("./SourceEditorFrame");

const loadSource = codeMirrorView(() => import("./SourceEditorFrame"));
let code: SourceCode | undefined;
let request: Promise<void> | undefined;

export function currentSourceView(): SourceCode["SourceEditorFrame"] | undefined {
  return code?.SourceEditorFrame;
}

// useSurface only exposes a full-page source view once its matching runtime has loaded.
export function sourceOverlays(): SourceCode["sourceOverlayTools"] {
  if (!code) throw new Error("Source overlay requested without a loaded source editor");
  return code.sourceOverlayTools;
}

/** Code only: no document, selection, request, or editor instance outlives its owner here. */
export function preloadSourceMode(): Promise<void> {
  if (!request) {
    request = loadSource().then(
      ({ SourceEditorFrame, sourceOverlayTools }) => {
        code = { SourceEditorFrame, sourceOverlayTools };
      },
      (cause: unknown) => {
        request = undefined;
        throw cause;
      },
    );
  }
  return request;
}
