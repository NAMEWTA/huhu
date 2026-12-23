import { randomUUID } from "node:crypto";
import { errors, HuhuError } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, durableExternal, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { AGENT_CATALOG } from "../shared/catalog.js";
import { isAgentTool, publicAgentTool } from "./tool-access.js";

export interface AgentEnvironmentSelection {
  id: string;
  revision: string;
}

export function mergeLaunchEnvironment(
  base: Record<string, string> | undefined,
  overlay: Record<string, string>,
  platform = process.platform,
): Record<string, string> {
  if (platform !== "win32") return { ...base, ...overlay };
  const entries = new Map<string, [string, string]>();
  for (const [name, value] of [...Object.entries(base ?? {}), ...Object.entries(overlay)]) {
    const folded = name.replace(/[a-z]/g, (letter) => letter.toUpperCase());
    entries.set(folded, [name, value]);
  }
  return Object.fromEntries(entries.values());
}

const key = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/);
const value = z
  .string()
  .max(16_384)
  .regex(/^[^\0]*$/);
const provider = z.enum([...AGENT_CATALOG.map(({ id }) => id), "shell"] as const);
const profileFields = z.strictObject({
  name: z.string().trim().min(1).max(160),
  provider,
  ordinary: z.array(z.strictObject({ name: key, value })).max(64),
});
const revision = z.uuidv4();
const identity = z.strictObject({ id: z.uuidv4(), expectedRevision: revision });
const profile = profileFields.extend({ id: z.uuidv4(), revision });
export type AgentEnvironmentProfile = z.infer<typeof profile>;
const summary = profile.extend({ ordinary: z.array(z.strictObject({ name: key, value: value.optional() })) });
const base = { ...publicAgentTool, desktopOnly: true } as const;
const document = z.strictObject({ profiles: z.array(profile) });
const profileFile = ".huhu/homecli/launch-environments.json";

export const agentEnvironmentDescriptors = {
  list: defineCapabilityDescriptor({
    ...base,
    name: "homecli.sessions.environments.list",
    scope: "read",
    risk: "high",
    title: "列出 HomeCLI 启动环境",
    description: "读取当前资料库的普通启动环境。",
    input: z.strictObject({}),
    output: z.strictObject({ profiles: z.array(summary) }),
  }),
  save: defineCapabilityDescriptor({
    ...base,
    ...durableExternal,
    name: "homecli.sessions.environments.save",
    scope: "admin",
    risk: "high",
    title: "保存 HomeCLI 启动环境",
    description: "按版本保存普通变量。",
    input: profileFields.extend({ id: z.uuidv4().optional(), expectedRevision: revision.nullable() }),
    output: summary,
  }),
  remove: defineCapabilityDescriptor({
    ...base,
    ...durableExternal,
    name: "homecli.sessions.environments.remove",
    scope: "admin",
    risk: "high",
    title: "删除 HomeCLI 启动环境",
    description: "按版本移除当前资料库中的启动环境。",
    input: identity,
    output: z.strictObject({ removed: z.literal(true) }),
  }),
};

function summarize({ ordinary, ...fields }: AgentEnvironmentProfile) {
  return { ...fields, ordinary: ordinary.map(({ name }) => ({ name })) };
}

export function registerAgentEnvironments(api: HuhuApi) {
  const files = api.vault.files;
  function read() {
    const record = files.read(profileFile);
    if (!record) return { profiles: [], version: null };
    return { profiles: document.parse(JSON.parse(record.bytes.toString("utf8"))).profiles, version: record.version };
  }
  function conflict(): never {
    throw new HuhuError("VERSION_CONFLICT", "启动环境已变化，请重新选择");
  }
  api.defineCapability(
    bindCapability(agentEnvironmentDescriptors.list, async ({ caller }) => {
      const { profiles } = read();
      return { profiles: isAgentTool(caller) ? profiles.map(summarize) : profiles };
    }),
  );
  api.defineCapability(
    bindCapability(
      agentEnvironmentDescriptors.save,
      async ({ signal, caller, parentOperationId }, { id, expectedRevision, ...fields }) => {
        if ((id === undefined) !== (expectedRevision === null))
          throw errors.invalidInput("环境 ID 和预期版本必须一起提供");
        if (new Set(fields.ordinary.map(({ name }) => name.toUpperCase())).size !== fields.ordinary.length)
          throw errors.invalidInput("环境变量名不能重复");
        const entry = { ...fields, id: id ?? randomUUID(), revision: randomUUID() };
        await files.withCommit([profileFile], async (write) => {
          const { profiles, version } = read();
          if (id && profiles.find((item) => item.id === id)?.revision !== expectedRevision) conflict();
          const updated = id ? profiles.map((item) => (item.id === id ? entry : item)) : [...profiles, entry];
          await write(profileFile, Buffer.from(JSON.stringify({ profiles: updated })), {
            expectedVersion: version,
            beforeCommit: () => signal.throwIfAborted(),
          });
        });
        return isAgentTool(caller) || parentOperationId ? summarize(entry) : entry;
      },
    ),
  );
  api.defineCapability(
    bindCapability(agentEnvironmentDescriptors.remove, async ({ signal }, { id, expectedRevision }) => {
      await files.withCommit([profileFile], async (write) => {
        const { profiles, version } = read();
        if (profiles.find((item) => item.id === id)?.revision !== expectedRevision) conflict();
        await write(profileFile, Buffer.from(JSON.stringify({ profiles: profiles.filter((item) => item.id !== id) })), {
          expectedVersion: version,
          beforeCommit: () => signal.throwIfAborted(),
        });
      });
      return { removed: true as const };
    }),
  );
  return (
    selection: AgentEnvironmentSelection,
    program: AgentEnvironmentProfile["provider"],
  ): AgentEnvironmentProfile => {
    const entry = read().profiles.find(({ id }) => id === selection.id);
    if (!entry || entry.revision !== selection.revision || entry.provider !== program) return conflict();
    return entry;
  };
}
