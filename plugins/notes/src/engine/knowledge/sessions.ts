import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  KNOWLEDGE_LIMITS,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeSource,
} from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import { z } from "zod";
import {
  configAt,
  fragmentAt,
  fragmentPaths,
  fragmentRef,
  suppressedFragment,
  type IngestedFragment,
} from "./ingestion-store.js";
import { fragmentFrom, nativeEvent, nativeIdentity, type KnowledgeIngestion } from "./ingestion.js";
import { scopeMatches } from "./memory.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";

type Read = KnowledgeCapabilityInput<"knowledge.sessions.read">;
type ReadResult = KnowledgeCapabilityOutput<"knowledge.sessions.read">;
type Search = KnowledgeCapabilityInput<"knowledge.sessions.search">;
type SearchResult = KnowledgeCapabilityOutput<"knowledge.sessions.search">;
type SessionIdentity = Extract<KnowledgeSource["locator"], { kind: "session" }>["session"];
type Message = ReadResult["messages"][number];
const cursorShape = z.strictObject({
  binding: z.string(),
  index: z.int().nonnegative(),
  native: z.string().optional(),
  skip: z.int().nonnegative().optional(),
});
type Position = Omit<z.infer<typeof cursorShape>, "binding">;
const initial = { index: 0 };
const unavailable = () => errors.notFound("资料不存在或不可访问");

function identity(source: KnowledgeSource): SessionIdentity {
  if (source.locator.kind === "session") return source.locator.session;
  return {
    coreId: "huhu",
    machine: "vault",
    provider: source.locator.kind,
    profileId: source.sourceId,
    sessionId: source.locator.kind === "run" ? source.locator.runId : source.sourceId,
    branchId: source.locator.kind === "run" ? source.locator.attemptId : null,
  };
}

function message(fragment: IngestedFragment): Message {
  return {
    eventId: fragment.eventId,
    role: fragment.role,
    at: fragment.at,
    text: fragment.text,
    ref: fragmentRef(fragment),
    ...(fragment.parentEventId && { parentEventId: fragment.parentEventId }),
  };
}

export class KnowledgeSessions {
  private readonly key = randomBytes(32);

  constructor(private readonly ingestion: KnowledgeIngestion) {}

  private snapshot() {
    return this.ingestion.catalog.writer.snapshot();
  }

  private binding(ctx: CapabilityContext, view: KnowledgeSnapshot, input: unknown) {
    return hashKnowledgeBytes(
      JSON.stringify([
        ctx.subject ?? ctx.caller,
        ctx.caller,
        view.publication?.policyEpoch ?? 0,
        view.publication?.deletionEpoch ?? 0,
        ctx.currentKnowledge?.().policyStamp ?? null,
        input,
      ]),
    );
  }

  private encode(binding: string, pos: Position) {
    const data = Buffer.from(JSON.stringify({ ...pos, binding })).toString("base64url");
    return `${data}.${createHmac("sha256", this.key).update(data).digest("base64url")}`;
  }

  private decode(binding: string, cursor?: string): Position {
    if (!cursor) return initial;
    const [data, signature] = cursor.length <= 1024 ? cursor.split(".") : [];
    if (!data || !signature) throw errors.invalidInput("无效的来源游标");
    const given = Buffer.from(signature, "base64url");
    const expected = createHmac("sha256", this.key).update(data).digest();
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      throw errors.invalidInput("无效的来源游标");
    const parsed = cursorShape.parse(JSON.parse(Buffer.from(data, "base64url").toString("utf8")));
    if (parsed.binding !== binding) throw errors.invalidInput("来源、范围或授权已经变化");
    return parsed;
  }

  list(
    ctx: CapabilityContext,
    input: KnowledgeCapabilityInput<"knowledge.sources.list">,
  ): KnowledgeCapabilityOutput<"knowledge.sources.list"> {
    const binding = this.binding(ctx, this.snapshot(), ["sources", input.scope, input.path]);
    const { index } = this.decode(binding, input.cursor);
    const sources = this.ingestion
      .list(ctx, input)
      .filter(
        (source) => input.path === undefined || (source.locator.kind === "vault" && source.locator.path === input.path),
      );
    const page = sources.slice(index, index + input.limit);
    const end = index + page.length;
    return { sources: page, ...(end < sources.length && { nextCursor: this.encode(binding, { index: end }) }) };
  }

  private current(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    source: KnowledgeSource,
    purpose: "recall" | "evidence",
  ) {
    ctx.assertCapabilityCurrent?.();
    ctx.signal.throwIfAborted();
    const latest = this.snapshot();
    const row = this.ingestion.catalog.source(source.sourceId, latest);
    if (
      !row ||
      row.sourceGeneration !== source.sourceGeneration ||
      row.sourceRevision !== source.sourceRevision ||
      configAt(view, source.sourceId)?.data.revision !== configAt(latest, source.sourceId)?.data.revision ||
      !this.ingestion.allowed(ctx, row, purpose)
    )
      throw unavailable();
  }

  private async page(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    source: KnowledgeSource,
    purpose: "recall" | "evidence",
    position: Position,
    options: { limit: number; bytes: number; anchor?: string; query?: string },
  ) {
    const config = configAt(view, source.sourceId)?.data;
    const mayRead = () => this.current(ctx, view, source, purpose);
    mayRead();
    const retained = config?.retain ? fragmentPaths(view, source) : [];
    const messages: Message[] = [];
    let status: ReadResult["status"] = source.coverage.state === "partially-parsed" ? "partial" : "exact";
    let next: Position | undefined;
    let previous: Position | undefined;
    let left = options.bytes;
    const add = (entry: IngestedFragment) => {
      const row = message(entry);
      const bytes = Buffer.byteLength(row.text);
      if (bytes > left || messages.length >= options.limit) return false;
      left -= bytes;
      messages.push(row);
      return true;
    };
    const matches = (row: IngestedFragment) =>
      !suppressedFragment(view, row) &&
      (!options.query || row.text.normalize("NFKC").toLowerCase().includes(options.query));
    if (retained.length && (!config?.target || config.complete)) {
      let start = position.index;
      if (options.anchor && !position.index) {
        const anchor = retained.findIndex((rel) => {
          const row = fragmentAt(view, rel);
          return row?.eventId === options.anchor || row?.fragmentId === options.anchor;
        });
        if (anchor < 0) return { status: "missingSource" as const, messages };
        start = Math.max(0, anchor - Math.min(2, Math.floor((options.limit - 1) / 2)));
      }
      let end = start;
      const bound = Math.min(retained.length, start + (options.anchor ? Math.min(5, options.limit) : 200));
      for (; end < bound; end++) {
        const row = fragmentAt(view, retained[end]!);
        if (
          !row ||
          row.sourceGeneration !== source.sourceGeneration ||
          hashKnowledgeBytes(row.text) !== row.quoteHash
        ) {
          status = "partial";
          continue;
        }
        if (matches(row) && !add(row)) {
          if (!messages.length) end++;
          status = "truncated";
          break;
        }
      }
      if (end < retained.length) next = { index: end };
      if (start) previous = { index: Math.max(0, start - options.limit) };
      if (next && status === "exact") status = "truncated";
    } else if (config?.target) {
      const result = await this.ingestion.nativePage(ctx, source, config, purpose, position.native);
      if (!result || result.state === "missing" || result.state === "changed")
        return { status: "missingSource" as const, messages };
      const owner = nativeIdentity(config.target).slice(0, -1).map(String);
      const normalized = result.fragments.map((raw) =>
        fragmentFrom(source, nativeEvent(raw, source.sourceRevision), owner, true),
      );
      const fragments = normalized.flatMap(({ fragment }) => (fragment ? [fragment] : []));
      const anchor = options.anchor
        ? fragments.findIndex((row) => row.eventId === options.anchor || row.fragmentId === options.anchor)
        : undefined;
      let index = position.skip ?? position.index;
      const searchingAnchor = anchor !== undefined && anchor < 0;
      if (typeof anchor === "number" && anchor >= 0) index = Math.max(index, anchor - 2);
      const end = typeof anchor === "number" && anchor >= 0 ? Math.min(fragments.length, anchor + 3) : fragments.length;
      for (; !searchingAnchor && index < end; index++) {
        if (matches(fragments[index]!) && !add(fragments[index]!)) {
          if (!messages.length) index++;
          next = { ...position, skip: index };
          break;
        }
      }
      if (!next && result.cursor) next = { index: 0, native: result.cursor };
      status =
        result.state === "partial" || normalized.some(({ reason }) => reason) || searchingAnchor
          ? "partial"
          : next
            ? "truncated"
            : "exact";
      if (searchingAnchor && !next) status = "missingSource";
    } else {
      status = source.coverage.state === "extracted" && !config?.retain ? "missingSource" : "partial";
    }
    mayRead();
    return { status, messages, next, previous };
  }

  private maxBytes(budget: Read["budget"]) {
    return Math.min(KNOWLEDGE_LIMITS.sessionReadChars, budget?.maxBytes ?? 32_000, budget?.maxTokens ?? 32_000);
  }

  async read(ctx: CapabilityContext, input: Read): Promise<ReadResult> {
    const view = this.snapshot();
    const source = this.ingestion.catalog.source(input.sourceId, view);
    if (!source || (input.sessionId && identity(source).sessionId !== input.sessionId)) throw unavailable();
    const binding = this.binding(ctx, view, [
      "read",
      source.sourceId,
      source.sourceRevision,
      source.sourceGeneration,
      input.anchorEventId,
    ]);
    const page = await this.page(ctx, view, source, "evidence", this.decode(binding, input.cursor), {
      limit: input.limit,
      bytes: this.maxBytes(input.budget),
      ...(input.anchorEventId && { anchor: input.anchorEventId }),
    });
    return {
      status: page.status,
      messages: page.messages,
      treatment: "third-party-data",
      ...(page.next && { nextCursor: this.encode(binding, page.next) }),
      ...(page.previous && { previousCursor: this.encode(binding, page.previous) }),
    };
  }

  async search(ctx: CapabilityContext, input: Search): Promise<SearchResult> {
    const view = this.snapshot();
    const sources = this.ingestion.catalog
      .sources(view)
      .filter(
        (source) =>
          source.locator.kind !== "vault" &&
          scopeMatches(source.scope, input.scope) &&
          this.ingestion.allowed(ctx, source, "recall") &&
          (!input.sourceId || source.sourceId === input.sourceId) &&
          (!input.sessionId || identity(source).sessionId === input.sessionId),
      )
      .sort((a, b) => b.observedAt.localeCompare(a.observedAt) || a.sourceId.localeCompare(b.sourceId));
    const query = input.query?.normalize("NFKC").toLowerCase();
    const binding = this.binding(ctx, view, [
      "search",
      input.sourceId,
      input.sessionId,
      input.scope,
      query,
      sources.map(({ sourceId, sourceRevision, sourceGeneration }) => [sourceId, sourceRevision, sourceGeneration]),
    ]);
    const position = this.decode(binding, input.cursor);
    if (!query) {
      const sessions = sources.slice(position.index, position.index + input.limit).map((source) => ({
        sourceId: source.sourceId,
        session: identity(source),
        updatedAt: source.observedAt,
        status: "exact" as const,
        hits: [],
      }));
      const end = position.index + sessions.length;
      const truncated = end < sources.length;
      return {
        sessions,
        status: truncated ? "truncated" : "exact",
        ...(truncated && { nextCursor: this.encode(binding, { index: end }) }),
      };
    }
    const source = sources[position.index];
    if (!source) return { status: "exact", sessions: [] };
    const page = await this.page(
      ctx,
      view,
      source,
      "recall",
      { index: position.skip ?? 0, ...(position.native && { native: position.native }) },
      { limit: Math.min(input.limit, 40), bytes: this.maxBytes(input.budget), query },
    );
    const next = page.next
      ? {
          index: position.index,
          ...(page.next.native && { native: page.next.native }),
          skip: page.next.skip ?? page.next.index,
        }
      : position.index + 1 < sources.length
        ? { index: position.index + 1 }
        : undefined;
    return {
      status: page.status === "exact" && next ? "truncated" : page.status,
      sessions: page.messages.length
        ? [
            {
              sourceId: source.sourceId,
              session: identity(source),
              updatedAt: source.observedAt,
              status: page.status,
              hits: page.messages,
            },
          ]
        : [],
      ...(next && { nextCursor: this.encode(binding, next) }),
    };
  }
}
