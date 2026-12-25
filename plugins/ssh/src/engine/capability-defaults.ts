import { z } from "zod";

export const Ok = z.object({ ok: z.literal(true) });
export const ssh = { plugin: "ssh", exposable: false, defaultExposed: false } as const;
export const external = { ...ssh, exposable: true } as const;
export const resource = { ...external, resourceGuarded: "ssh.hosts" } as const;
