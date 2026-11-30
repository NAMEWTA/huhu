import { defineHomeWidget } from "@huhu/contracts";
import { z } from "zod";

export const homecliEntryHomeWidget = defineHomeWidget({
  owner: "homecli",
  id: "entry",
  title: "homecli",
  description: "打开工作区的 Agent 会话。",
  defaultSize: { w: 3, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 6, h: 6 },
  maxInstances: 1,
  configSchema: z.strictObject({}),
  defaultConfig: {},
  capabilities: [{ name: "homecli.runtime.coreStatus", required: true }],
});
