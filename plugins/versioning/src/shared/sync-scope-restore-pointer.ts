import { z } from "zod";
export const ScopeRestorePointer = z.strictObject({
  previewId: z.uuidv4(),
  remote: z.string().min(1),
  ref: z.string().regex(/^refs\/huhu\/explicit-scope-v1\/[0-9a-f]{64}$/u),
  commit: z.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u),
  sourceBookId: z.uuidv4(),
});
export type ScopeRestorePointer = z.infer<typeof ScopeRestorePointer>;
