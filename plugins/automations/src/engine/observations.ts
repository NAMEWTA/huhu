import { HcObservationTarget, PlanRefSchema } from "@huhu/contracts";
import { z } from "zod";
const Target = z.union([z.strictObject({ kind: z.enum(["task", "homecli-session"]), id: z.string().min(1).max(256) }), HcObservationTarget]);
const Status = z.enum(["open", "not_started", "running", "waiting_input", "completed", "succeeded", "failed", "unknown"]);
const Cadence = z.int().positive().max(86_400);
const Condition = z.discriminatedUnion("kind", [z.strictObject({ kind: z.literal("change") }), z.strictObject({ kind: z.literal("threshold"), status: Status.exclude(["unknown"]), seconds: Cadence })]);
const Settings = z.strictObject({
  title: z.string().trim().min(1).max(200),
  target: Target,
  everySeconds: Cadence,
  condition: Condition,
  repeat: z.boolean().default(false),
  stopAtTerminal: z.boolean().default(true),
  effect: z.enum(["notification", "task", "both", "comment"]).default("notification"),
});
export type ObservationConfiguration = z.output<typeof Settings> & z.output<typeof PlanRefSchema>;
