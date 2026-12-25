type SourceFrame = typeof import("./SourceEditorFrame").SourceEditorFrame;

let frame: SourceFrame | undefined;
let request: Promise<void> | undefined;

export function currentSourceView(): SourceFrame | undefined {
  return frame;
}

/** Code only: no document, selection, request, or editor instance outlives its owner here. */
export function preloadSourceMode(): Promise<void> {
  if (!request) {
    request = import("./SourceEditorFrame").then(
      (module) => {
        frame = module.SourceEditorFrame;
      },
      (cause: unknown) => {
        request = undefined;
        throw cause;
      },
    );
  }
  return request;
}
