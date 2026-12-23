import type { CapabilityResult } from "@huhu/contracts";
import { expect } from "vitest";
import { run } from "../../../apps/cli/src/main.js";
import type { RunningEngine } from "../../../apps/engine/src/boot.js";
import {
  mcpRequest,
  mcpRpc,
  openMcpSession,
  openRecoverableMcpSession,
} from "../../../packages/kernel/test/fixtures/mcp-http.js";

export const externalEntries = ["CLI", "HTTP MCP"] as const;
export type ExternalEntry = (typeof externalEntries)[number];

export async function externalToolEntry(
  entry: ExternalEntry,
  engine: RunningEngine,
  token: string,
  recover?: string | null,
) {
  const cli = async <T>(...args: string[]) => {
    const out: string[] = [];
    await run([...args, "--vault", engine.vault.root, "--json"], {
      out: (line) => out.push(line),
      err: (line) => out.push(line),
    });
    return JSON.parse(out.join("")) as CapabilityResult<T>;
  };
  if (entry === "CLI") {
    return {
      recovery: undefined,
      list: async () => {
        const result = await cli<{ name: string }[]>("capabilities", "list");
        if (!result.ok) throw Error(result.error.code);
        return result.data.map(({ name }) => name);
      },
      call: <T = unknown>(name: string, input: unknown, intentKey?: string) =>
        cli<T>("call", name, "--input-json", JSON.stringify(input), ...(intentKey ? ["--intent-key", intentKey] : [])),
    };
  }
  const endpoint = `http://127.0.0.1:${engine.port}/mcp`;
  const recovered =
    recover === undefined ? undefined : await openRecoverableMcpSession(endpoint, token, recover ?? undefined);
  const session = recovered?.handle ?? (await openMcpSession(endpoint, token));
  const rpc = async (method: string, params: unknown) => {
    const response = await mcpRequest(endpoint, token, mcpRpc(method, params), session);
    expect(response.status).toBe(200);
    const reply = (await response.json()) as {
      error?: { code: number; message: string };
      result: {
        tools?: { name: string; inputSchema: unknown }[];
        isError?: boolean;
        content?: { text: string }[];
        structuredContent?: { data: unknown; opId?: string };
      };
    };
    if (reply.error) throw Object.assign(new Error(reply.error.message), { code: reply.error.code });
    return reply.result;
  };
  return {
    recovery: recovered?.recovery,
    list: async () =>
      (await rpc("tools/list", {})).tools!.map(({ name, inputSchema }) => {
        expect(inputSchema).toMatchObject({ type: "object" });
        return name.replaceAll("_", ".");
      }),
    call: async <T = unknown>(name: string, input: unknown, intentKey?: string): Promise<CapabilityResult<T>> => {
      const response = await rpc("tools/call", {
        name: name.replaceAll(".", "_"),
        arguments: input,
        ...(intentKey && { _meta: { "huhu.dev/intent-key": intentKey } }),
      });
      if (response.isError) return { ok: false, error: JSON.parse(response.content![0]!.text) };
      const opId = response.structuredContent?.opId;
      return { ok: true, data: response.structuredContent?.data as T, ...(opId && { opId }) };
    },
  };
}
