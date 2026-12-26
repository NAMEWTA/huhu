import { durableExternal } from "@huhu/kernel";

export const publicTool = { plugin: "ledger", risk: "normal", exposable: true, defaultExposed: false } as const;
export const read = { ...publicTool, scope: "read" } as const;
export const write = { ...publicTool, scope: "write", ...durableExternal } as const;
