import { withArchiveStyles } from "./archives/archive-styles.js";
import { notesFeature } from "./notes-feature-intent.js";

// Type-only owners never run when an ordinary file opens. Each actual view
// continues importing its own controls and CSS statically, before it is revealed.
export const rememberViewAssets = notesFeature(() => import("./RememberMemory.js"));
export const knowledgeStatusAssets = notesFeature(async () => {
  const [{ KnowledgeJobs }, { VaultTextIndex }] = await Promise.all([
    import("./KnowledgeJobs.js"),
    import("./VaultTextIndex.js"),
  ]);
  return { KnowledgeJobs, VaultTextIndex };
});
export const wikiViewAssets = notesFeature(async () => {
  const [wiki] = await Promise.all([import("./KnowledgeWiki.js"), knowledgeStatusAssets.load()]);
  return wiki;
});
export const memoryViewAssets = notesFeature(async () => {
  // The panel opens its capture dialog immediately. A document can also
  // request that dialog alone without importing the list or its status.
  const [memory] = await Promise.all([
    import("./KnowledgeMemory.js"),
    knowledgeStatusAssets.load(),
    rememberViewAssets.load(),
  ]);
  return memory;
});
export const inspectorViewAssets = notesFeature(() => import("./NoteInspector.js"));
export const archiveViewAssets = withArchiveStyles(notesFeature(() => import("./NotesArchivePane.js")));
