import type { build } from "vite";
export function measurePreviewModalOwnership(
  buildVite: typeof build,
  editorRoot: string,
): Promise<Record<string, { initiallyLoaded: boolean; presentAfterRequest: boolean }>>;
