import type { build } from "vite";
export function measurePreviewModalOwnership(
  buildVite: typeof build,
  editorRoot: string,
): Promise<Record<string, { initiallyLoaded: boolean; presentAfterRequest: boolean }>>;

export function measurePropertyPanelOwnership(
  builder: typeof build,
  root: string,
): Promise<
  Record<"panels" | "languageFields", Record<string, { initiallyLoaded: boolean; presentAfterRequest: boolean }>>
>;
