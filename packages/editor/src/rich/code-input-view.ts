import { codeMirrorViews } from "./codemirror-view";

export const codeInputView = codeMirrorViews(() => import("./code-input-styles"));
