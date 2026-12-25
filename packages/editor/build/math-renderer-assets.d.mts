import type { Plugin } from "vite";

export function mathRendererTarget(editorRoot: string, source: string, importer?: string): string | null;
export function mathRendererAssets(editorRoot: string): Plugin;
