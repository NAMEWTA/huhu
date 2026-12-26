import { withArchiveStyles } from "./archives/archive-styles.js";
import { notesFeature } from "./notes-feature-intent.js";

// Type-only owners never run when an ordinary file opens. Each actual view
// continues importing its own controls and CSS statically, before it is revealed.
export const wikiViewAssets = notesFeature(() => import("./KnowledgeWiki.js"));
export const memoryViewAssets = notesFeature(() => import("./KnowledgeMemory.js"));
export const inspectorViewAssets = notesFeature(() => import("./NoteInspector.js"));
export const archiveViewAssets = withArchiveStyles(notesFeature(() => import("./NotesArchivePane.js")));
