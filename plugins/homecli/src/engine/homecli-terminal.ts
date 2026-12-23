import { errors } from "@huhu/contracts";
import type { z } from "zod";
import { ShellLaunchInput } from "./capabilities.js";
import type { SessionsService } from "./sessions.js";

export interface HomecliTerminalService {
  launch(input: z.input<typeof ShellLaunchInput>, signal?: AbortSignal): Promise<{ id: string }>;
}

export function createHomecliTerminal(
  sessions: SessionsService,
  hooks: { assertWritable(): void; onLaunch(): void },
): HomecliTerminalService {
  return {
    async launch(input, signal) {
      hooks.assertWritable();
      const parsed = ShellLaunchInput.safeParse(input);
      if (!parsed.success) throw errors.invalidInput("普通本机终端启动参数无效");
      const { id } = await sessions.launch(parsed.data, signal);
      hooks.onLaunch();
      return { id };
    },
  };
}
