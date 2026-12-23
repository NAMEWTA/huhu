import { z } from "zod";

export const automationId = z.string().min(1).max(256);
export const AutomationObjectRefSchema = z.strictObject({ kind: automationId, id: automationId });
export type AutomationObjectRef = z.infer<typeof AutomationObjectRefSchema>;

export const PlanRefSchema = z.strictObject({ planId: automationId, revision: automationId });
export type PlanRef = z.infer<typeof PlanRefSchema>;
export const PlanSourceSchema = z.strictObject({ plugin: automationId, object: AutomationObjectRefSchema });
export type PlanSource = z.infer<typeof PlanSourceSchema>;

export const PlanOwnerSchema = z.discriminatedUnion("scope", [
  z.strictObject({ scope: z.literal("vault"), vaultId: automationId }),
  z.strictObject({ scope: z.literal("device"), vaultId: automationId, machineId: automationId }),
  z.strictObject({
    scope: z.literal("connection"),
    vaultId: automationId,
    machineId: automationId,
    connectionId: automationId,
  }),
]);
export type PlanOwner = z.infer<typeof PlanOwnerSchema>;
