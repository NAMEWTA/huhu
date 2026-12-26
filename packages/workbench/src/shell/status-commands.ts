import { createContext, useContext } from "react";

export interface StatusCommand {
  id: "engine-status" | "plugin-status" | "mcp-status" | "shortcuts";
  quiet?: boolean;
  readOnly?: boolean;
  title: string;
  run(): void;
}

// 命令面板也能脱离工作台独立使用。只有已装配的宿主提供实际状态与操作。
export const StatusCommandsContext = createContext<readonly StatusCommand[]>([]);
export function useStatusCommands() {
  return useContext(StatusCommandsContext);
}
