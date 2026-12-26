import { z } from "zod";

/** Shared ordinary Git baseline DTO; no host filesystem dependency. */
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
export const WorkbenchRepositoryBaseline = z.strictObject({
  id: digest,
  head: z
    .string()
    .regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u)
    .nullable(),
  symbolicRef: z.string().nullable(),
  index: digest.nullable(),
});
export type WorkbenchRepositoryBaseline = z.infer<typeof WorkbenchRepositoryBaseline>;
