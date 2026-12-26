import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  KNOWLEDGE_BUDGET_STATE_DIR,
  KNOWLEDGE_LIMITS,
  errors,
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeRef,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { assertUnlinkedPath } from "../vault-path.js";
import { scopeMatches } from "./memory.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import type { KnowledgeSnapshot } from "./publication.js";
import {
  epochs as viewEpochs,
  known,
  owner,
  type Budget,
  type ContextRequest,
  type Supplement,
  type Target,
} from "./recall-policy.js";

export type SnapshotEntry = {
  context?: { request: ContextRequest; stamp: string } | undefined;
  selection?: { snapshotId: string; sources: Set<KnowledgeRef> } | undefined;
  caller: string;
  owner: string;
  version: string;
  expires: number;
  refs: KnowledgeRef[];
};
type Charge = { chars: number; bytes: number; tokens: number };
const SESSION = {
  chars: KNOWLEDGE_LIMITS.sessionChars,
  bytes: KNOWLEDGE_LIMITS.sessionChars * 3,
  tokens: KNOWLEDGE_LIMITS.sessionChars,
};
const EMPTY = { chars: 0, bytes: 0, tokens: 0 };
const usage = z.strictObject({
  start: z.int().nonnegative(),
  used: z.strictObject({ chars: z.int().nonnegative(), bytes: z.int().nonnegative(), tokens: z.int().nonnegative() }),
});
export function weight(text: string): Charge {
  return { chars: text.length, bytes: Buffer.byteLength(text), tokens: Buffer.byteLength(text) };
}
function add(a: Charge, b: Charge): Charge {
  return { chars: a.chars + b.chars, bytes: a.bytes + b.bytes, tokens: a.tokens + b.tokens };
}
function fits(total: Charge, limit: Charge) {
  return total.chars <= limit.chars && total.bytes <= limit.bytes && total.tokens <= limit.tokens;
}
export class RecallSession {
  private readonly recent = new Map<string, SnapshotEntry>();
  private readonly cursorKey = randomUUID();
  private readonly volatile = new Map<string, { start: number; used: Charge }>();

  constructor(
    private readonly api: HuhuApi,
    private readonly now: () => Date,
    private readonly version: (view: KnowledgeSnapshot, ctx: CapabilityContext) => string,
    private readonly navigationStamp: (
      ctx: CapabilityContext,
      view: KnowledgeSnapshot,
      request: ContextRequest,
    ) => string,
  ) {}

  clear() {
    this.recent.clear();
  }

  get(id: string) {
    return this.recent.get(id);
  }

  budget(ctx: CapabilityContext, request?: Budget) {
    const holder = hashKnowledgeBytes(owner(ctx));
    const rel = `${KNOWLEDGE_BUDGET_STATE_DIR}/${holder}.json`;
    const key = this.api.vault.files.abs(rel);
    const moment = this.now().getTime();
    let prior = this.volatile.get(holder);
    if (!this.api.vault.files.readOnly) {
      assertUnlinkedPath(this.api.vault.files, rel);
      try {
        prior = usage.parse(JSON.parse(readFileSync(key, "utf8")));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    const state =
      prior && moment - prior.start < KNOWLEDGE_LIMITS.sessionWindowMs ? prior : { start: moment, used: EMPTY };
    const limit = {
      chars: KNOWLEDGE_LIMITS.responseChars,
      bytes: request?.maxBytes ?? SESSION.bytes,
      tokens: request?.maxTokens ?? SESSION.tokens,
    };
    let used = EMPTY;
    let dropped = false;
    const available = (text: string) => {
      const next = add(used, weight(text));
      return fits(next, limit) && fits(add(state.used, next), SESSION);
    };
    const accept = (text: string) => {
      if (!available(text)) {
        dropped = true;
        return false;
      }
      used = add(used, weight(text));
      return true;
    };
    const finish = () => {
      const next = { ...state, used: add(state.used, used) };
      if (used.chars) {
        if (this.api.vault.files.readOnly) this.volatile.set(holder, next);
        else {
          mkdirSync(path.dirname(key), { recursive: true, mode: 0o700 });
          const temp = key + "." + randomUUID() + ".next";
          writeFileSync(temp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
          renameSync(temp, key);
        }
      }
      return {
        returnedChars: used.chars,
        sessionChars: next.used.chars,
        sessionLimit: SESSION.chars,
        budgetExceeded: dropped,
      };
    };
    return {
      accept,
      available,
      finish,
      truncated: () => {
        dropped = true;
      },
    };
  }

  cursor(ctx: CapabilityContext, view: KnowledgeSnapshot, key: unknown, offset: number): string {
    const sig = createHmac("sha256", this.cursorKey)
      .update(JSON.stringify([owner(ctx), this.version(view, ctx), key, offset]))
      .digest("hex");
    return `${offset}.${sig}`;
  }

  offset(ctx: CapabilityContext, view: KnowledgeSnapshot, key: unknown, cursor: string | undefined): number {
    if (!cursor) return 0;
    const match = /^(\d{1,8})\.([a-f0-9]{64})$/.exec(cursor);
    if (!match) throw errors.invalidInput("无效的分页游标");
    const offset = Number(match[1]);
    const expected = this.cursor(ctx, view, key, offset);
    if (cursor.length !== expected.length || !timingSafeEqual(Buffer.from(cursor), Buffer.from(expected))) {
      throw errors.invalidInput("分页游标已失效，请重新查询");
    }
    return offset;
  }

  rememberUse(
    prefix: "query" | "snap",
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    refs: KnowledgeRef[],
    context?: SnapshotEntry["context"],
    selection?: SnapshotEntry["selection"],
  ) {
    const now = this.now().getTime();
    for (const [id, value] of this.recent) if (value.expires <= now) this.recent.delete(id);
    if (this.recent.size >= 1024) this.recent.delete(this.recent.keys().next().value!);
    const id = `${prefix}-${randomUUID().replaceAll("-", "")}`;
    const expires = now + KNOWLEDGE_LIMITS.sessionWindowMs;
    this.recent.set(id, {
      caller: ctx.caller,
      owner: owner(ctx),
      version: this.version(view, ctx),
      expires,
      refs,
      context,
      selection,
    });
    return { id, expiresAt: new Date(expires).toISOString() };
  }

  currentUse(ctx: CapabilityContext, view: KnowledgeSnapshot, entry: SnapshotEntry) {
    return (
      entry.caller === ctx.caller &&
      entry.owner === owner(ctx) &&
      entry.expires > this.now().getTime() &&
      entry.version === this.version(view, ctx)
    );
  }

  private currentSnapshot(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: KnowledgeCapabilityInput<"knowledge.context.check">,
  ) {
    const epochs = viewEpochs(view);
    const snapshot = this.recent.get(input.snapshotId);
    if (
      snapshot?.context &&
      this.currentUse(ctx, view, snapshot) &&
      (!input.purpose || input.purpose === snapshot.context.request.purpose) &&
      (!input.scope ||
        (scopeMatches(input.scope, snapshot.context.request.scope) &&
          scopeMatches(snapshot.context.request.scope ?? {}, input.scope))) &&
      (input.policyEpoch === undefined || input.policyEpoch === epochs.policyEpoch) &&
      (input.deletionEpoch === undefined || input.deletionEpoch === epochs.deletionEpoch) &&
      snapshot.context.stamp === this.navigationStamp(ctx, view, snapshot.context.request)
    )
      return snapshot.context.request;
  }

  requireSnapshot(ctx: CapabilityContext, view: KnowledgeSnapshot, input: Supplement) {
    const request = this.currentSnapshot(ctx, view, input);
    if (!request) throw known();
    return request;
  }

  requireSelection(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: Supplement & { queryId: string },
    ref: Target,
    proof: boolean,
  ) {
    const { scope } = this.requireSnapshot(ctx, view, input);
    const query = this.recent.get(input.queryId);
    if (
      typeof ref !== "string" ||
      !query?.selection ||
      query.selection.snapshotId !== input.snapshotId ||
      !this.currentUse(ctx, view, query) ||
      !(proof ? query.selection.sources.has(ref) : query.refs.includes(ref))
    )
      throw known();
    return { scope, sources: query.selection.sources };
  }

  check(
    ctx: CapabilityContext,
    view: KnowledgeSnapshot,
    input: KnowledgeCapabilityInput<"knowledge.context.check">,
  ): KnowledgeCapabilityOutput<"knowledge.context.check"> {
    const epochs = viewEpochs(view);
    const valid = !!this.currentSnapshot(ctx, view, input);
    const snapshot = this.recent.get(input.snapshotId);
    if (!valid && snapshot?.context && snapshot.caller === ctx.caller && snapshot.owner === owner(ctx))
      this.recent.delete(input.snapshotId);
    return valid
      ? { ...epochs, valid: true }
      : { ...epochs, valid: false, reason: "SNAPSHOT_INVALIDATED", rebuildRequired: true, invalidatedRefs: [] };
  }
}
