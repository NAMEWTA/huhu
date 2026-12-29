import { withViewStyles } from "./view-styles.js";

// Claim the shared stylesheet before Vite marks its URL as seen for any of
// the three views. All owners then wait on the same request or retry.
export const loadReview = withViewStyles(() => import("./components/ReviewDiff.js"), "差异样式加载失败").load;

// File comparisons in the graph use ReviewDiff too. Start the narrower
// dependency first so a graph retry never owns the notes stylesheet.
const loadGraph = withViewStyles(() => import("./commit-graph-view.js"), "提交图样式加载失败").load;

export async function withCommitGraph<T>(load: () => Promise<T>) {
  const [, , view] = await Promise.all([loadReview(), loadGraph(), load()]);
  return view;
}
