import type { Plugin } from "vite";

export function editorCatalogKeyspace(editorRoot: string): Plugin<{ collect: object }>;
