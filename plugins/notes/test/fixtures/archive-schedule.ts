import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import {
  KNOWLEDGE_CAPABILITY_CONTRACTS as contracts,
  NATIVE_HISTORY_SERVICE,
  createNativeHistoryConsumerFixture,
  type NativeHistoryReader,
  type KnowledgeScope,
} from "@huhu/contracts";
import { CapabilityRegistry, EventBus, createHuhuContext } from "@huhu/kernel";
import { SystemDeletion, Vault } from "@huhu/vault";
import { KnowledgeArchive } from "../../src/engine/knowledge/archive.js";
import { KnowledgeIngestion } from "../../src/engine/knowledge/ingestion.js";
import { scopeIdentity } from "../../src/engine/knowledge/maintenance-policy.js";
import { maintenanceFingerprint } from "../../src/engine/knowledge/maintenance-work.js";
import { modelInputCost } from "../../src/engine/knowledge/model.js";
import { hashKnowledgeBytes } from "../../src/engine/knowledge/normalize-source.js";
import { KNOWLEDGE_DIR } from "../../src/engine/knowledge/publication.js";
import { knowledgeFixture } from "./knowledge.js";

export const archiveScope = { projectId: "Atlas" };
export const otherScope = { projectId: "Boreal" };
export const day = 86_400_000;

type Options = { count: number; since?: number; other?: boolean; padded?: boolean };

// Only the native history port is synthetic. Leave extraction, consumption and all results to the Engine.
export async function archiveSources(root: string, { count, since, other, padded }: Options) {
  const vault = await Vault.open(root, { create: true });
  try {
    const vaultId = vault.id;
    const f = knowledgeFixture(root);
    const host = createHuhuContext({
      registry: new CapabilityRegistry(),
      events: new EventBus(() => vaultId),
      vault: {
        files: f.files,
        stateDir: f.stateDir,
        vaultId,
        index: f.index,
        repo: f.catalog.semantic,
        deletion: new SystemDeletion(f.files, async () => false),
      },
      call: async () => {
        throw new Error("unexpected capability");
      },
    });
    const api = host.facade("notes", host.root);
    const start = since ?? Date.now();
    const reader: NativeHistoryReader = {
      async read({ source }, authorize) {
        if (!(await authorize(source))) throw new Error("history access denied");
        const label = source.machineId + "-" + source.nativeSessionId;
        const quote = label + " uses Qt6." + (padded ? " Additional project context.".repeat(52) : "");
        return {
          source,
          state: "exact",
          omissions: [],
          cursor: null,
          fragments: [
            {
              eventId: hashKnowledgeBytes(label),
              nativeEventId: label,
              parentEventId: null,
              byteOffset: 10,
              role: "user",
              quote,
              at: new Date(start - 3_600_000).toISOString(),
            },
          ],
        };
      },
    };
    api.provide(NATIVE_HISTORY_SERVICE, reader);
    const ingestion = new KnowledgeIngestion(
      api,
      f.catalog,
      () => new Date(start),
      () => {},
    );
    const { sources } = createNativeHistoryConsumerFixture();
    const request = () => ({
      caller: "desktop" as const,
      requestId: randomUUID(),
      signal: new AbortController().signal,
    });
    const ids: string[] = [];
    for (let i = 0; i < count + (other ? 1 : 0); i++) {
      const base = sources[i % 2]!;
      const target = {
        ...base,
        vaultId,
        nativeSessionId: i < 2 ? "same-session" : "session-" + i,
        sourceId: hashKnowledgeBytes("source-" + i),
        sourceRevision: hashKnowledgeBytes("revision-" + i),
      };
      const input = contracts["knowledge.sources.configure"].input.parse({
        registration: { kind: "session", target },
        expectedRevision: "r0",
        scope: i < count ? archiveScope : otherScope,
        permissions: { evidence: true, recall: true, extract: true, model: true, wiki: true },
        retain: true,
        admission: "auto",
      });
      const { sourceId } = await ingestion.configure(request(), input);
      const source = f.catalog.source(sourceId)!;
      const ingest = () => ingestion.ingest(request(), { sourceId, expectedRevision: source.sourceRevision });
      const result = await ingest();
      if (result.accepted !== 1 || result.more) throw new Error("incomplete native session");
      if (!i && (await ingest()).accepted !== 0) throw new Error("duplicate event accepted");
      ids.push(sourceId);
    }
    // Desktop scenario starts with a previously armed scope. No completion or receipt is seeded.
    if (since !== undefined) await new KnowledgeArchive(f.catalog, ingestion, vaultId, () => since).arm(() => true);
    return ids;
  } finally {
    await vault.close();
  }
}

export function archiveView(root: string, scope: KnowledgeScope = archiveScope) {
  const view = knowledgeFixture(root, true).catalog.writer.snapshot();
  const prefix = KNOWLEDGE_DIR + "/jobs/archive/" + maintenanceFingerprint(scopeIdentity(scope)) + "/";
  const clock = view.read(prefix + "clock.json");
  return {
    clock: clock ? (JSON.parse(clock.bytes.toString("utf8")) as { since?: string; completed?: string }) : null,
    consumed: view.entries(prefix + "consumed/").sort(),
    staged: view.entries(KNOWLEDGE_DIR + "/jobs/maintenance/staged/").sort(),
    pages: Object.fromEntries(
      view
        .entries("")
        .filter((file) => file.endsWith(".md"))
        .map((file) => [file, hashKnowledgeBytes(view.read(file)!.bytes)]),
    ),
  };
}

// Two quoted decisions and their full source references fit the 1,200-byte reply limit.
// Empty extractions exercise the larger input window without returning decisions.
export function extractionGroups(ids: string[]) {
  return Array.from({ length: Math.ceil(ids.length / 2) }, (_, i) => ids.slice(i * 2, i * 2 + 2));
}

type Proof = { ref: string; text: string };
export async function archiveModel(facts = true, exhaustFirstBatch = false) {
  const extractions: string[][] = [];
  const batches: string[][] = [];
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        if (!Buffer.isBuffer(chunk)) throw new Error("合成 HTTP 请求流必须是字节");
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks).toString("utf8");
      const { messages, max_tokens } = JSON.parse(body);
      const work = JSON.parse(messages[1].content);
      const extracting = work.stage === "extract";
      const material: Proof[] = extracting ? work.material : work.evidence;
      (extracting ? extractions : batches).push(material.map(({ ref }) => ref));
      const candidates =
        extracting && facts
          ? material.map(({ ref, text }) => {
              const statement = text.split(" Additional")[0]!;
              return {
                type: "decision",
                subject: statement.split(" ")[0],
                attribute: "framework",
                statement,
                evidence: [{ ref, quote: statement }],
                uncertainty: "low",
              };
            })
          : [];
      // Charge at most the actual input cost and reserved output of this request.
      const full = exhaustFirstBatch && !extracting && batches.length === 1;
      const prompt = full ? modelInputCost(messages) : 32;
      const completion = full ? max_tokens : 8;
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ candidates }) } }],
          usage: { prompt_tokens: prompt, completion_tokens: completion, total_tokens: prompt + completion },
        }),
      );
    } catch {
      res.writeHead(400).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("archive endpoint unavailable");
  return {
    extractions,
    batches,
    endpoint: "http://127.0.0.1:" + address.port,
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
