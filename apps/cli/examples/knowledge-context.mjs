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
  async function invoke(args) {
    const { stdout } = await run(executable, [...prefix, ...args, "--vault", vault, "--json"], {
      timeout: 15_000,
      maxBuffer: 512_000,
    }).catch((failure) => {
      if (typeof failure.stdout === "string" && failure.stdout.trim()) return { stdout: failure.stdout };
      throw new Error("HUHU_CLI_UNAVAILABLE");
    });
    return result(JSON.parse(stdout));
  }
  return {
    onDisconnect: () => () => {},
    async tools() {
      return new Set((await invoke(["capabilities", "list"])).map(({ name }) => name));
    },
    call(name, input) {
      return invoke(["call", name, "--input-json", JSON.stringify(input)]);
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
    async tools() {
      if (!connected) throw new Error("HUHU_DISCONNECTED");
      const { tools } = await client.listTools();
      return new Set(tools.map(({ name }) => name.replaceAll("_", ".")));
    },
    onDisconnect(callback) {
      if (connected) listeners.add(callback);
      else callback();
      return () => listeners.delete(callback);
    },
    async call(name, input) {
      if (!connected) throw new Error("HUHU_DISCONNECTED");
      const reply = await client.callTool({ name: name.replaceAll(".", "_"), arguments: input });
      if (!reply.isError && reply.structuredContent && "data" in reply.structuredContent)
        return reply.structuredContent.data;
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

async function confirmTools(bound, query) {
  const names = await bound.tools();
  const required = ["knowledge.describe", "knowledge.context.get", "knowledge.context.check"];
  if (query) required.push("knowledge.search", "knowledge.read");
  const missing = required.filter((name) => !names.has(name));
  if (missing.length) throw new Error("HUHU_MISSING_TOOLS " + missing.join(", "));
  const description = await bound.call("knowledge.describe", {});
  if (description.contractVersion !== 2) throw new Error("HUHU_UNSUPPORTED_KNOWLEDGE_CONTRACT");
  return description;
}

const injectionKey = (ref, section) => JSON.stringify([ref, section ?? null]);

// The server meters the session. The caller also caps the combined UTF-8 text sent for one question.
async function selectPages(
  bound,
  snapshot,
  injected,
  { query, section, evidence, maxBytes = 4096 },
  { scope, purpose = "recall" },
) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new Error("HUHU_INVALID_BUDGET");
  let remaining = Math.min(8000, maxBytes);
  const pages = [];
  const selected = new Set();
  function account(reply) {
    if (reply.policyEpoch !== snapshot.policyEpoch || reply.deletionEpoch !== snapshot.deletionEpoch)
      throw new Error("HUHU_SESSION_CHANGED");
    remaining = Math.min(remaining, reply.budget.sessionLimit - reply.budget.sessionChars);
  }
  const { snapshotId, policyEpoch, deletionEpoch } = snapshot;
  const binding = { snapshotId, policyEpoch, deletionEpoch, purpose };
  const search = await bound.call("knowledge.search", {
    query,
    ...(scope && { scope }),
    supplement: binding,
    view: "auto",
    limit: 5,
    budget: { maxBytes: remaining },
  });
  account(search);
  if (!search.queryId) throw new Error("HUHU_INVALID_KNOWLEDGE_HIT");
  const selection = { ...binding, queryId: search.queryId };
  let omitted = search.dropped;
  for (const hit of search.hits.slice(0, 5)) {
    if (!["wiki", "memory"].includes(hit.contentKind) || !hit.ref || hit.historical)
      throw new Error("HUHU_INVALID_KNOWLEDGE_HIT");
    const requested = hit.contentKind === "wiki" && section ? section : undefined;
    if (
      selected.has(hit.ref) ||
      (!evidence && (injected.has(injectionKey(hit.ref)) || injected.has(injectionKey(hit.ref, requested))))
    )
      continue;
    selected.add(hit.ref);
    if (remaining <= 0) {
      omitted++;
      continue;
    }
    const input = { ref: hit.ref, supplement: selection, budget: { maxBytes: remaining } };
    if (requested) input.section = requested;
    let page;
    try {
      page = await bound.call("knowledge.read", input);
    } catch (error) {
      if (error.message !== "NOT_FOUND") throw error;
      omitted++;
      continue;
    }
    if (page.ref !== hit.ref || page.contentKind !== hit.contentKind || page.historical)
      throw new Error("HUHU_REFERENCE_CHANGED");
    const bytes = Buffer.byteLength(page.content ?? "");
    if (!bytes || bytes > remaining) omitted++;
    else {
      remaining -= bytes;
      const { ref, content, time, freshness, coverage, sourceRefs, truncated } = page;
      pages.push({
        ref,
        ...(requested && { section: requested }),
        content,
        time,
        freshness,
        coverage,
        sourceRefs,
        truncated,
      });
    }
    account(page);
  }
  const { route, coverage, freshness } = search;
  const supplement = { route, coverage, freshness, pages, omitted };
  if (evidence) {
    const ref = pages
      .flatMap((page) => page.sourceRefs)
      .find((candidate) => /^huhu:\/\/knowledge\/(source|evidence)\//.test(candidate));
    if (!ref || remaining <= 0) throw new Error("HUHU_EVIDENCE_UNAVAILABLE");
    const proof = await bound.call("knowledge.read", { ref, supplement: selection, budget: { maxBytes: remaining } });
    account(proof);
    if (proof.ref !== ref || proof.historical || !proof.content || Buffer.byteLength(proof.content) > remaining)
      throw new Error("HUHU_EVIDENCE_UNAVAILABLE");
    const { content, time, freshness, truncated } = proof;
    supplement.evidence = { ref, content, time, freshness, truncated };
  }
  return supplement;
}

/** Start every model request inside forModel. Bind again on reconnect or subject/vault change. */
export function knowledgeSession({ clearDerived, context = { maxTokens: 512, maxBytes: 4096 }, now = Date.now }) {
  const request = structuredClone(context);
  let source;
  let snapshot;
  let unlisten;
  let generation = 0;
  let contextGeneration = 0;
  const injected = new Set();
  let preparation = Promise.resolve();

  function clear() {
    contextGeneration += 1;
    injected.clear();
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
    const checked = await bound.call("knowledge.context.check", {
      snapshotId,
      policyEpoch,
      deletionEpoch,
      scope: request.scope,
      purpose: request.purpose,
    });
    return (
      checked.valid === true &&
      checked.policyEpoch === policyEpoch &&
      checked.deletionEpoch === deletionEpoch &&
      Date.parse(value.expiresAt) > now()
    );
  }

  function forModel(startModel, options = {}) {
    const started = preparation.then(async () => {
      const bound = source;
      const lease = generation;
      if (!bound) {
        clear();
        throw new Error("HUHU_DISCONNECTED");
      }
      let value = snapshot;
      try {
        const description = await confirmTools(bound, options.query);
        if (generation !== lease) throw new Error("HUHU_SESSION_CHANGED");
        if (!(await check(bound, value))) {
          if (generation !== lease) throw new Error("HUHU_SESSION_CHANGED");
          clear();
          value = await bound.call("knowledge.context.get", request);
          if (!(await check(bound, value))) throw new Error("HUHU_SNAPSHOT_INVALID");
        }
        if (generation !== lease) throw new Error("HUHU_SESSION_CHANGED");
        const supplement = options.query ? await selectPages(bound, value, injected, options, request) : undefined;
        if (supplement && !(await check(bound, value))) throw new Error("HUHU_SNAPSHOT_INVALID");
        if (generation !== lease) throw new Error("HUHU_SESSION_CHANGED");
        snapshot = value;
        const marker = contextGeneration;
        for (const page of supplement?.pages ?? []) {
          if (page.truncated === false) injected.add(injectionKey(page.ref, page.section));
        }
        return { marker, bound, value, result: startModel(value, supplement, description.contractVersion) };
      } catch (error) {
        if (generation === lease) clear();
        throw error;
      }
    });
    preparation = started.then(
      () => {},
      () => {},
    );
    return started.then(async ({ result, marker, bound, value }) => {
      try {
        const output = await result;
        if (marker !== contextGeneration) throw new Error("HUHU_SESSION_CHANGED");
        const valid = await check(bound, value);
        if (!valid || marker !== contextGeneration) throw new Error("HUHU_SESSION_CHANGED");
        return output;
      } catch (error) {
        if (marker === contextGeneration) clear();
        throw error;
      }
    });
  }

  return { bind, forModel, disconnect: () => bind(undefined) };
}

async function main() {
  const [mode, query, ...flags] = process.argv.slice(2);
  const section = flags.find((arg) => arg.startsWith("--section="))?.slice("--section=".length);
  const evidence = flags.includes("--evidence");
  const { HUHU_VAULT_PATH, HUHU_MCP_URL, HUHU_MCP_TOKEN, HUHU_CLI } = process.env;
  let source;
  if (mode === "cli" && HUHU_VAULT_PATH)
    source = cliKnowledge({ vault: HUHU_VAULT_PATH, ...(HUHU_CLI && { executable: HUHU_CLI }) });
  else if (mode === "mcp" && HUHU_MCP_URL && HUHU_MCP_TOKEN)
    source = await mcpKnowledge({ url: HUHU_MCP_URL, token: HUHU_MCP_TOKEN });
  else throw new Error("Use cli with HUHU_VAULT_PATH, or mcp with HUHU_MCP_URL and HUHU_MCP_TOKEN");

  const session = knowledgeSession({ clearDerived() {} });
  session.bind(source);
  try {
    const output = await session.forModel(
      (snapshot, supplement, contractVersion) => ({ contractVersion, snapshot, supplement }),
      { query, section, evidence },
    );
    process.stdout.write(JSON.stringify(output, null, 2) + "\n");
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
