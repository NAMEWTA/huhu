import { withViewStyles } from "./view-styles.js";

// Claim the shared stylesheet before Vite marks its URL as seen for any of
// the three views. All owners then wait on the same request or retry.
export const loadReview = withViewStyles(() => import("./components/ReviewDiff.js"), "差异样式加载失败").load;

export async function withReview<T>(load: () => Promise<T>) {
  const [, view] = await Promise.all([loadReview(), load()]);
  return view;
}
