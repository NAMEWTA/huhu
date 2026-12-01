import { NativeHistoryRow, NativeHistorySource, NativeHistoryTarget, NativeHistoryWindow, NativeHistoryWindowInput } from "@huhu/contracts";
import { z } from "zod";
import { agentIds } from "./catalog.js";

// The #18 reader keeps its shared contract. The workbench can browse the full homecli catalog.
const provider = z.enum(agentIds);
export const WorkbenchHistoryTarget = NativeHistoryTarget.extend({ provider });
export const WorkbenchHistorySource = NativeHistorySource.extend({ provider });
export const WorkbenchHistoryRow = NativeHistoryRow.extend({ provider, partial: z.boolean().optional() });
export const WorkbenchHistoryWindowInput = NativeHistoryWindowInput.extend({ source: WorkbenchHistorySource, tail: z.boolean().optional() });
export const WorkbenchHistoryWindow = NativeHistoryWindow.extend({ source: WorkbenchHistorySource });

export type WorkbenchHistoryTarget = z.infer<typeof WorkbenchHistoryTarget>;
export type WorkbenchHistorySource = z.infer<typeof WorkbenchHistorySource>;
export type WorkbenchHistoryRow = z.infer<typeof WorkbenchHistoryRow>;
export type WorkbenchHistoryWindow = z.infer<typeof WorkbenchHistoryWindow>;
export type WorkbenchHistoryWindowInput = z.infer<typeof WorkbenchHistoryWindowInput>;
