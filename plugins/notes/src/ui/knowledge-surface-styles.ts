import "./knowledge-surfaces.css";

// Keep this dependency independent of view code and controls. Vite waits for its
// stylesheet before resolving the entry, even when a view shares the same URL.
export const knowledgeSurfaceStyles = "stylesheet" as const;
