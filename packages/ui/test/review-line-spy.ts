import { compareReviewText } from "@huhu/contracts/line-diff-review";
import { vi } from "vitest";

// The actual comparison seam is shared by contracts and UI. Consumer tests observe
// the same real implementation without adding a production or test package.
vi.mock("@huhu/contracts/line-diff-review", async (original) => {
  const actual = await original<typeof import("@huhu/contracts/line-diff-review")>();
  return { ...actual, compareReviewText: vi.fn(actual.compareReviewText) };
});

export const observedReviewLines = vi.mocked(compareReviewText);
