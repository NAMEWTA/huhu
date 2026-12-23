import { z } from "zod";
import {
  KnowledgeHash,
  KnowledgeId,
  KnowledgePurpose,
  KnowledgeRevisionId,
  KnowledgeScope,
  KnowledgeVaultPath,
} from "./knowledge.js";

export const KnowledgeAccessResource = z.strictObject({
  id: KnowledgeId,
  path: KnowledgeVaultPath,
  scope: KnowledgeScope,
  revision: KnowledgeRevisionId,
  contentHash: KnowledgeHash,
  purposes: z.array(KnowledgePurpose),
  state: z.enum(["admitted", "pending", "withdrawn"]),
  wiki: z
    .strictObject({
      deletionEpoch: z.int().nonnegative(),
      sources: z.array(z.strictObject({ id: KnowledgeId, scope: KnowledgeScope })),
      editable: z.boolean(),
    })
    .optional(),
});
export type KnowledgeAccessResource = z.infer<typeof KnowledgeAccessResource>;
