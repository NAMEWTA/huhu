import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const run = promisify(execFile);

function result(envelope) {
  if (envelope?.ok === true && "data" in envelope) return envelope.data;
  throw new Error(envelope?.error?.code ?? "HUHU_REQUEST_FAILED");
}

export function cliKnowledge({ vault, executable = "huhu", prefix = [] }) {
  return {
    onDisconnect: () => () => {},
    async call(name, input) {
      const args = [...prefix, "call", name, "--vault", vault, "--input-json", JSON.stringify(input), "--json"];
      const { stdout } = await run(executable, args, { timeout: 15_000, maxBuffer: 512_000 }).catch((failure) => {
        if (typeof failure.stdout === "string" && failure.stdout.trim()) return { stdout: failure.stdout };
        throw new Error("HUHU_CLI_UNAVAILABLE");
      });
      return result(JSON.parse(stdout));
    },
  };
}

export async function mcpKnowledge({ url, token }) {
  const client = new Client({ name: "huhu-knowledge-context-example", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { authorization: "Bearer " + token } },
  });
  const listeners = new Set();
  let connected = true;
  function disconnected() {
    connected = false;
    for (const listener of listeners) listener();
    listeners.clear();
  }
  client.onclose = disconnected;
  client.onerror = disconnected;
  try {
    await client.connect(transport);
  } catch (error) {
    await client.close().catch(() => {});
    throw error;
  }
  return {
    onDisconnect(callback) {
      if (connected) listeners.add(callback);
      else callback();
      return () => listeners.delete(callback);
    },
    async call(name, input) {
      if (!connected) throw new Error("HUHU_DISCONNECTED");
      const reply = await client.callTool({ name: name.replaceAll(".", "_"), arguments: input });
      if (!reply.isError && reply.structuredContent && "data" in reply.structuredContent) return reply.structuredContent.data;
      const error = reply.content?.find((part) => part.type === "text");
      let code;
      try {
        code = JSON.parse(error?.text ?? "").code;
      } catch {}
      throw new Error(typeof code === "string" ? code : "HUHU_MCP_REQUEST_FAILED");
    },
    async close() {
      disconnected();
      await client.close();
    },
  };
}

/** Start every model request inside forModel. Bind again on reconnect or subject/vault change. */
export function knowledgeSession({ clearDerived, context = { maxTokens: 512, maxBytes: 4096 }, now = Date.now }) {
  let source;
  let snapshot;
  let unlisten;
  let generation = 0;
  let contextGeneration = 0;
  let preparation = Promise.resolve();

  function clear() {
    contextGeneration += 1;
    snapshot = undefined;
    clearDerived();
  }

  function bind(next) {
    generation += 1;
    unlisten?.();
    unlisten = undefined;
    source = next;
    clear();
    unlisten = next?.onDisconnect(() => bind(undefined));
  }

  async function check(bound, value) {
    if (!value || !(Date.parse(value.expiresAt) > now())) return false;
    const { snapshotId, policyEpoch, deletionEpoch } = value;
    const checked = await bound.call("knowledge.context.check", { snapshotId, policyEpoch, deletionEpoch });
    return checked.valid === true && checked.policyEpoch === policyEpoch && checked.deletionEpoch === deletionEpoch && Date.parse(value.expiresAt) > now();
  }

  function forModel(startModel) {
    const started = preparation.then(async () => {
      const bound = source;
      const lease = generation;
      if (!bound) {
        clear();
        throw new Error("HUHU_DISCONNECTED");
      }
      let value = snapshot;
      try {
        if (!(await check(bound, value))) {
          if (generation !== lease) throw new Error("HUHU_SESSION_CHANGED");
          clear();
          value = await bound.call("knowledge.context.get", context);
          if (!(await check(bound, value))) throw new Error("HUHU_SNAPSHOT_INVALID");
        }
        if (generation !== lease) throw new Error("HUHU_SESSION_CHANGED");
      } catch (error) {
        if (generation === lease) clear();
        throw error;
      }
      snapshot = value;
      // A request already handed to a model cannot be recalled by a later invalidation.
      return { result: startModel(value), marker: contextGeneration };
    });
    preparation = started.then(
      () => {},
      () => {},
    );
    return started.then(async ({ result, marker }) => {
      const output = await result;
      if (marker !== contextGeneration) throw new Error("HUHU_SESSION_CHANGED");
      return output;
    });
  }

  return { bind, forModel, disconnect: () => bind(undefined) };
}

async function main() {
  const [mode, query] = process.argv.slice(2);
  const { HUHU_VAULT_PATH, HUHU_MCP_URL, HUHU_MCP_TOKEN, HUHU_CLI } = process.env;
  let source;
  if (mode === "cli" && HUHU_VAULT_PATH) source = cliKnowledge({ vault: HUHU_VAULT_PATH, ...(HUHU_CLI && { executable: HUHU_CLI }) });
  else if (mode === "mcp" && HUHU_MCP_URL && HUHU_MCP_TOKEN) source = await mcpKnowledge({ url: HUHU_MCP_URL, token: HUHU_MCP_TOKEN });
  else throw new Error("Use cli with HUHU_VAULT_PATH, or mcp with HUHU_MCP_URL and HUHU_MCP_TOKEN");

  const derived = { toolResults: undefined, summary: "" };
  const session = knowledgeSession({
    clearDerived() {
      derived.toolResults = undefined;
      derived.summary = "";
    },
  });
  session.bind(source);
  try {
    const description = await source.call("knowledge.describe", {});
    if (query) {
      const snapshotId = await session.forModel((snapshot) => snapshot.snapshotId);
      const retrieval = await source.call("knowledge.search", { query, view: "auto", limit: 4, budget: { maxBytes: 4096 } });
      const hit = retrieval.hits[0];
      const detail = hit && (await source.call("knowledge.read", { ref: hit.ref, budget: { maxBytes: 4096 } }));
      const evidenceRef = detail?.sourceRefs[0];
      const evidence = evidenceRef && (await source.call("knowledge.read", { ref: evidenceRef, budget: { maxBytes: 4096 } }));
      derived.toolResults = { snapshotId, retrieval, detail, evidence };
    }
    await session.forModel((snapshot) => {
      const { retrieval, detail, evidence } = derived.toolResults?.snapshotId === snapshot.snapshotId ? derived.toolResults : {};
      const output = {
        contractVersion: description.contractVersion,
        snapshot,
        ...(evidence && { evidence: { ref: evidence.ref, time: evidence.time, freshness: evidence.freshness }, detailRef: detail.ref }),
        ...(retrieval && { freshness: retrieval.freshness, coverage: retrieval.coverage }),
      };
      process.stdout.write(JSON.stringify(output, null, 2) + "\n");
    });
  } finally {
    session.disconnect();
    await source.close?.();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write((error instanceof Error ? error.message : "HUHU_REQUEST_FAILED") + "\n");
    process.exitCode = 1;
  });
}
