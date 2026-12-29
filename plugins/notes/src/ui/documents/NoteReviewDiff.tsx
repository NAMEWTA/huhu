import { deferredUi } from "@huhu/ui/deferred";
import type { ReviewDiffProps } from "@huhu/ui/review";
import { withViewStyles } from "@huhu/ui/view-styles";

/** The conflict dialog owns the review renderer; closing it releases the view, never the editor. */
export const NoteReviewDiff = deferredUi<ReviewDiffProps>(
  "文档差异",
  withViewStyles(() => import("@huhu/ui/review").then(({ ReviewDiff }) => ReviewDiff), "文档差异样式加载失败").load,
).component;
