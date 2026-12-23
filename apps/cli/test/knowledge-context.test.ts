import { expect, test, vi } from "vitest";

type Options = { query: string; section?: string; maxBytes?: number; evidence?: boolean };
type Supplement = {
  pages: { ref: string; section?: string; content: string; truncated: boolean }[];
  omitted: number;
  evidence?: { content: string };
};
type Context = { purpose: string; scope?: { scopeId: string } };
type Session = {
  bind(client: unknown): void;
  forModel<T>(start: (snapshot: unknown, supplement: Supplement) => T, options: Options): Promise<T>;
};

const path = new URL("../examples/knowledge-context.mjs", import.meta.url).href;
const { knowledgeSession } = (await import(/* @vite-ignore */ path)) as {
  knowledgeSession(options: { clearDerived(): void; context?: Context | undefined }): Session;
};
const query = "人工决策";
const receive = (_: unknown, supplement: Supplement) => supplement;
const evidenceRef = "huhu://knowledge/evidence/ev-abcde?revision=rev-abcde";

const binding = { snapshotId: "current", policyEpoch: 1, deletionEpoch: 2, purpose: "recall" };

function client(context?: Context) {
  const tools = new Set([
    "knowledge.describe",
    "knowledge.context.get",
    "knowledge.context.check",
    "knowledge.search",
    "knowledge.read",
  ]);
  const hits = Array.from({ length: 6 }, (_, index) => ({
    contentKind: "wiki",
    ref: "huhu://knowledge/wiki/doc-abcde" + index + "?revision=rev-abcde",
  }));
  const state = { valid: true, contractVersion: 2, sessionChars: 0, hits, truncated: false, readDeletionEpoch: 2 };
  const epochs = { policyEpoch: 1, deletionEpoch: 2 };
  const call = vi.fn(async (name: string, input: { ref?: string }) => {
    const budget = { sessionChars: state.sessionChars, sessionLimit: 40000 };
    if (name === "knowledge.describe") return { contractVersion: state.contractVersion };
    if (name === "knowledge.context.get")
      return { ...epochs, snapshotId: "current", expiresAt: new Date(Date.now() + 60000).toISOString() };
    if (name === "knowledge.context.check") return { ...epochs, valid: state.valid };
    if (name === "knowledge.search")
      return { ...epochs, queryId: "query-current", budget, hits: state.hits, nextCursor: "do-not-follow", dropped: 1 };
    if (name !== "knowledge.read") throw new Error("unexpected call");
    return {
      ...epochs,
      deletionEpoch: state.readDeletionEpoch,
      truncated: state.truncated,
      budget,
      ref: input.ref,
      sourceRefs: [evidenceRef],
      contentKind: input.ref === evidenceRef ? "evidence" : "wiki",
      content: input.ref === evidenceRef ? "原句" : "页",
    };
  });
  const clearDerived = vi.fn();
  const session = knowledgeSession({ clearDerived, context });
  session.bind({ call, tools: async () => tools, onDisconnect: () => () => {} });
  const inputs = (method: string) => call.mock.calls.filter(([name]) => name === method).map(([, input]) => input);
  return { session, inputs, state, tools, clearDerived };
}

test("one automatic selection reads at most five precise sections once without paging, raw fallback or writes", async () => {
  const { session, inputs, state } = client();
  const options = { query, section: "结论", maxBytes: 18 };
  const first = await session.forModel(receive, options);
  expect(first.pages.map((page) => page.ref)).toEqual(state.hits.slice(0, 5).map((hit) => hit.ref));
  expect(inputs("knowledge.search")).toEqual([
    { query, supplement: binding, view: "auto", limit: 5, budget: { maxBytes: 18 } },
  ]);
  expect(inputs("knowledge.read")).toEqual(
    first.pages.map(({ ref }, i) => ({
      ref,
      supplement: { ...binding, queryId: "query-current" },
      section: "结论",
      budget: { maxBytes: 18 - i * 3 },
    })),
  );
  expect((await session.forModel(receive, options)).pages).toEqual([]);
  expect(inputs("knowledge.read")).toHaveLength(5);
  state.hits = [];
  expect((await session.forModel(receive, options)).pages).toEqual([]);
  expect(inputs("knowledge.read")).toHaveLength(5);
});

test("each section and the whole revision remain eligible until delivered in full", async () => {
  const { session, inputs, state } = client();
  state.hits = state.hits.slice(0, 1);
  const read = async (section?: string, maxBytes = 4096) =>
    (await session.forModel(receive, { query, ...(section && { section }), maxBytes })).pages;
  state.truncated = true;
  expect(await read("甲", 3)).toMatchObject([{ section: "甲", truncated: true }]);
  state.truncated = false;
  expect(await read("甲")).toMatchObject([{ section: "甲", truncated: false }]);
  expect(await read("甲")).toEqual([]);
  expect(await read("乙")).toMatchObject([{ section: "乙" }]);
  expect(await read()).toHaveLength(1);
  expect(await read("丙")).toEqual([]);
  expect(inputs("knowledge.read")).toHaveLength(4);
});

test("non-default purpose binds search, selection and proof, and changed deletion epochs stop dispatch", async () => {
  const scope = { scopeId: "scope-example" };
  const { session, inputs, state } = client({ scope, purpose: "export" });
  state.hits = state.hits.slice(0, 1);
  await session.forModel(receive, { query, evidence: true });
  const supplement = { ...binding, purpose: "export" };
  expect(inputs("knowledge.search")).toMatchObject([{ scope, supplement }]);
  const selected = { ...supplement, queryId: "query-current" };
  expect(inputs("knowledge.read")).toMatchObject([
    { supplement: selected },
    { ref: evidenceRef, supplement: selected },
  ]);
  state.readDeletionEpoch++;
  const start = vi.fn();
  await expect(session.forModel(start, { query, evidence: true })).rejects.toThrow("HUHU_SESSION_CHANGED");
  expect(start).not.toHaveBeenCalled();
});

test("only explicit proof reads a source, and no selection exceeds the session or UTF-8 allowance", async () => {
  const { session, inputs, state } = client();
  state.hits = state.hits.slice(0, 1);
  expect((await session.forModel(receive, { query, evidence: true })).evidence?.content).toBe("原句");
  expect(inputs("knowledge.read").map(({ ref }) => ref)).toEqual([state.hits[0]!.ref, evidenceRef]);
  const limited = client();
  expect((await limited.session.forModel(receive, { query, maxBytes: 6 })).pages).toHaveLength(2);
  limited.state.sessionChars = 40000;
  expect((await limited.session.forModel(receive, { query })).pages).toHaveLength(0);
  expect(limited.inputs("knowledge.read")).toHaveLength(2);
});

test("missing tools, old contracts and unexpected source hits stop before sending a question", async () => {
  const { session, inputs, state, tools } = client();
  const model = vi.fn();
  tools.delete("knowledge.read");
  await expect(session.forModel(model, { query })).rejects.toThrow("HUHU_MISSING_TOOLS");
  tools.add("knowledge.read");
  state.contractVersion = 1;
  await expect(session.forModel(model, { query })).rejects.toThrow("HUHU_UNSUPPORTED_KNOWLEDGE_CONTRACT");
  state.contractVersion = 2;
  state.hits[0]!.contentKind = "source";
  await expect(session.forModel(model, { query })).rejects.toThrow("HUHU_INVALID_KNOWLEDGE_HIT");
  expect(inputs("knowledge.read")).toEqual([]);
  expect(model).not.toHaveBeenCalled();
});

test("revocation during a model request discards the reply and clears derived state", async () => {
  const { session, state, clearDerived } = client();
  await expect(
    session.forModel(
      () => {
        clearDerived.mockClear();
        state.valid = false;
        return "stale";
      },
      { query },
    ),
  ).rejects.toThrow("HUHU_SESSION_CHANGED");
  expect(clearDerived).toHaveBeenCalledOnce();
});
