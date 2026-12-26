import type { build } from "vite";
export type ClipboardOwner =
  | "tiptap"
  | "code"
  | "jsxBlock"
  | "jsxInline"
  | "drag"
  | "table"
  | "trailing"
  | "tree"
  | "properties"
  | "lintEdit"
  | "source";
export function clipboardPreviewOwners(
  builder: typeof build,
  root: string,
): Promise<
  Record<
    ClipboardOwner,
    { codemirror: string[]; entry: boolean; imageListener: boolean; wysiwyg: boolean; sourceClipboard: boolean }
  >
>;
