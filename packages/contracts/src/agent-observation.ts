import { z } from "zod";

const id = z.string().min(1).max(256);
const host = { id, coreId: id, machineId: id };
export const HcObservationTarget = z.discriminatedUnion("kind", [
  z.strictObject({ ...host, kind: z.literal("hc-machine") }).refine(({ id, machineId }) => id === machineId),
  z.strictObject({ ...host, kind: z.literal("hc-session"), processGeneration: id }),
]);
export const HcObservationOption = z.object({ target: HcObservationTarget, title: z.string() });
export type HcObservationTarget = z.infer<typeof HcObservationTarget>;
export type HcObservationOption = z.infer<typeof HcObservationOption>;
