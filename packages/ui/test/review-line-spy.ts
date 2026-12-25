import { diffLines } from "diff";
import { vi } from "vitest";

// The actual dependency belongs to @huhu/ui. Shared consumer tests observe
// the same real implementation without adding a production or test package.
vi.mock("diff", async (original) => {
  const actual = await original<typeof import("diff")>();
  return { ...actual, diffLines: vi.fn(actual.diffLines) };
});

export const observedReviewLines = vi.mocked(diffLines);
