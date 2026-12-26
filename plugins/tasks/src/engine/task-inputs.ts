import { TaskCategorySchema, TaskFolderIdSchema, TaskStatusSchema, TaskTypeSchema } from "@huhu/contracts";
import { z } from "zod";

export const Id = z.object({ id: z.string() });
export const ListInput = z.strictObject({
  category: TaskCategorySchema.default("all"),
  status: z.array(TaskStatusSchema).optional(),
  type: TaskTypeSchema.optional(),
  tags: z.array(z.string()).optional(),
  query: z.string().optional(),
  folderId: TaskFolderIdSchema.nullable().optional(),
  includeDescendants: z.boolean().optional(),
});

export const Versioned = Id.extend({ expectedVersion: z.string() });
