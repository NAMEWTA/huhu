import { deferredUi } from "@huhu/ui/deferred";
import type { ReviewDiffProps } from "@huhu/ui/review";

/** The conflict dialog owns the review renderer; closing it releases the view, never the editor. */
export const NoteReviewDiff = deferredUi<ReviewDiffProps>("文档差异", () =>
  import("@huhu/ui/review").then(({ ReviewDiff }) => ReviewDiff),
).component;
