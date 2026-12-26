import { withArchiveStyles, withNotesStyles } from "./archives/archive-styles.js";
import { notesFeature } from "./notes-feature-intent.js";

// Vite marks a stylesheet URL seen before it loads. Give the shared sheet
// one owner before any concurrent view (including Memory's nested capture)
// starts its own preload. Its synchronous link capture ends before loadView().
const surfaces = withNotesStyles(
  notesFeature(() => import("./knowledge-surface-styles.js")),
  "知识面板样式加载失败，请重新打开。",
);

function knowledgeView<M extends object>(loadView: () => Promise<M>) {
  return notesFeature(async () => {
    const [, view] = await Promise.all([surfaces.load(), loadView()]);
    return view;
  });
}

export const rememberViewAssets = knowledgeView(() => import("./RememberMemory.js"));
export const knowledgeStatusAssets = notesFeature(async () => {
  const [{ KnowledgeJobs }, { VaultTextIndex }] = await Promise.all([
    import("./KnowledgeJobs.js"),
    import("./VaultTextIndex.js"),
  ]);
  return { KnowledgeJobs, VaultTextIndex };
});
export const wikiViewAssets = knowledgeView(async () => {
  const [wiki] = await Promise.all([import("./KnowledgeWiki.js"), knowledgeStatusAssets.load()]);
  return wiki;
});
export const memoryViewAssets = knowledgeView(async () => {
  // The panel opens its capture dialog immediately. A document can also
  // request that dialog alone without importing the list or its status.
  const [memory] = await Promise.all([
    import("./KnowledgeMemory.js"),
    knowledgeStatusAssets.load(),
    rememberViewAssets.load(),
  ]);
  return memory;
});
export const inspectorViewAssets = knowledgeView(() => import("./NoteInspector.js"));
export const archiveViewAssets = withArchiveStyles(notesFeature(() => import("./NotesArchivePane.js")));
