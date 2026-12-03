import { expect, test } from "vitest";
import { WorkspaceLayoutService } from "../src/engine/workspace-layout.js";
import type { Terminal } from "../src/engine/launch-binding.js";
import { placeSession, type SpaceLayout } from "../src/shared/workspace-layout.js";

const never = new AbortController().signal;
const layout: SpaceLayout = {
  tabs: [
    { id: "one", pane: { kind: "leaf", id: "pane-one", sessionId: "session-one" } },
    { id: "two", pane: { kind: "leaf", id: "pane-two", sessionId: "session-two" } },
  ],
};
const live = (address: string, pid: number, parent?: string): Terminal => ({
  address,
  pid,
  created_ms: pid * 1000,
  state: "live",
  finished_ms: null,
  exit_code: null,
  ...(parent && { parent, die_with_parent: true }),
});

function fixture() {
  let version = 1;
  let document = { format: 1, spaces: { demo: layout, other: layout }, revisions: { demo: version, other: version } };
  const events: [string, string | number | boolean][] = [];
  const terminals = new Map([
    ["box/t1", live("box/t1", 1)],
    ["box/t2", live("box/t2", 2, "t1")],
    ["box/t3", live("box/t3", 3)],
  ]);
  let generation = "original";
  let rejectCas = false;
  let otherController = false;
  let unavailable: string | undefined;
  let afterSave: (() => void) | undefined;
  const client = {
    async call(method: string, params: { value?: typeof document; version?: number; terminal?: string; keep?: boolean }) {
      if (method === "doc.get") return { version, value: document };
      if (method === "doc.set") {
        events.push([method, params.version!]);
        if (rejectCas) {
          version++;
          document = { ...document, revisions: { ...document.revisions, demo: version } };
          throw new Error("version conflict");
        }
        expect(params.version).toBe(version);
        version++;
        document = params.value!;
        afterSave?.();
        return { version };
      }
      if (method === "terminal.get") return terminals.get(params.terminal!);
      if (method === "terminal.keep") {
        events.push([method, params.keep!]);
        return {};
      }
      if (method === "terminal.kill") {
        events.push([method, params.terminal!]);
        if (params.terminal === unavailable) throw new Error("reply lost");
        for (const [address, terminal] of terminals) {
          if (params.terminal === address || (terminal.parent && params.terminal === `box/${terminal.parent}`)) terminals.set(address, { ...terminal, state: "finished" });
        }
        return terminals.get(params.terminal!);
      }
      throw new Error(method);
    },
  };
  const service = new WorkspaceLayoutService({
    documentName: "fixture",
    core: async () => client,
    spaces: { get: () => ({ id: "demo" }) },
    sessions: {
      list: () => [{ id: "first-shell" }],
      workspaceControl: (id: string) => (id === "session-two" && otherController ? "observer" : "manual"),
      workspaceChildControlled: () => false,
      async workspaceTerminalFacts() {
        return {
          client,
          terminals,
          roots: new Map([
            ["session-one", { record: { terminalId: "box/t1", name: "root", state: "running" }, terminal: terminals.get("box/t1"), generation }],
            ["session-two", { record: { terminalId: "box/t3", name: "second", state: "running" }, terminal: terminals.get("box/t3"), generation: "other" }],
          ]),
        };
      },
    },
    readOnly: false,
    signal: never,
  } as unknown as ConstructorParameters<typeof WorkspaceLayoutService>[0]);
  return {
    service,
    events,
    terminals,
    changeProcess: () => {
      generation = "replacement";
    },
    conflict: () => {
      rejectCas = true;
    },
    makeObserver: () => {
      otherController = true;
    },
    loseReply: (address: string) => {
      unavailable = address;
    },
    afterSave: (change: () => void) => {
      afterSave = change;
    },
  };
}

const input: Parameters<WorkspaceLayoutService["previewClose"]>[0] = {
  spaceId: "demo",
  baseVersion: 1,
  selection: { kind: "tabs", ids: ["one", "two"] },
};

test("新 Space 没有占位视图，首个标签只放入实际会话", async () => {
  const { service } = fixture();
  const initial = await service.read("new-space");
  expect(initial).toMatchObject({ version: 0, layout: { tabs: [] } });
  const first = placeSession(initial.layout, { kind: "tab" }, "first-shell", "first")!;
  expect(first.layout.tabs).toEqual([{ id: first.tab, pane: { kind: "leaf", id: first.leaf, sessionId: "first-shell" } }]);
  const selection = { kind: "space" as const };
  expect(await service.previewClose({ spaceId: "new-space", baseVersion: 0, selection }, true)).toMatchObject({ tabs: 0 });
  const saved = await service.update("new-space", 0, first.layout, never);
  expect(await service.previewClose({ spaceId: "new-space", baseVersion: saved.version, selection }, true)).toMatchObject({ tabs: 1 });
});

test("one layout CAS fences a batch close and its dependent terminal, preserving an observed process", async () => {
  const { service, events, makeObserver, terminals } = fixture();
  makeObserver();
  const preview = await service.previewClose(input, true);
  expect(events).toEqual([]);
  expect(preview).toMatchObject({
    closesTab: true,
    closesSpace: true,
    terminals: [
      { address: "box/t1", action: "terminate", ownership: "manual" },
      { address: "box/t2", action: "terminate", parent: "box/t1" },
      { address: "box/t3", action: "hide", ownership: "observer" },
    ],
  });
  await expect(service.close({ ...input, terminate: true, confirmation: preview.confirmation }, never)).resolves.toMatchObject({ layout: { tabs: [] }, version: 2 });
  expect(events).toEqual([
    ["doc.set", 1],
    ["terminal.kill", "box/t1"],
  ]);
  expect(terminals.get("box/t3")?.state).toBe("live");
});

test("a replaced process, new child or rejected CAS prevents a confirmed terminate from issuing a kill", async () => {
  for (const change of ["process", "child", "layout"] as const) {
    const { service, events, changeProcess, conflict, terminals } = fixture();
    const { confirmation } = await service.previewClose(input, true);
    if (change === "process") changeProcess();
    if (change === "child") terminals.set("box/t4", live("box/t4", 4, "t1"));
    if (change === "layout") conflict();
    await expect(service.close({ ...input, terminate: true, confirmation }, never)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(events).toEqual(change === "layout" ? [["doc.set", 1]] : []);
  }
});

test("reports verified root and child exits when another requested terminal remains alive", async () => {
  const { service, loseReply } = fixture();
  const { confirmation } = await service.previewClose(input, true);
  loseReply("box/t3");
  const result = await service.close({ ...input, terminate: true, confirmation }, never);
  expect(result).toMatchObject({
    results: [
      { address: "box/t1", state: "ended" },
      { address: "box/t2", state: "ended" },
      { address: "box/t3", state: "running" },
    ],
  });
});

test("a child transferred to another Vault after layout save fences the remaining kills", async () => {
  const { service, events, terminals, afterSave } = fixture();
  const { confirmation } = await service.previewClose(input, true);
  afterSave(() => terminals.set("box/t2", { ...terminals.get("box/t2")!, labels: { "huhu.vault": "another-vault" } }));
  const result = await service.close({ ...input, terminate: true, confirmation }, never);
  expect(events).toEqual([["doc.set", 1]]);
  expect(result.results.map(({ state }) => state)).toEqual(["running", "running", "running"]);
});

test("closing all views only changes the chosen layout and does not inspect or control processes", async () => {
  const { service, events, terminals } = fixture();
  const other = await service.read("other");
  const { confirmation, tabs } = await service.previewClose({ spaceId: "demo", baseVersion: 1, selection: { kind: "space" } }, true);
  expect(tabs).toBe(2);
  expect(events).toEqual([]);
  await expect(service.close({ spaceId: "demo", baseVersion: 1, selection: { kind: "space" }, confirmation, terminate: false }, never)).resolves.toMatchObject({ layout: { tabs: [] } });
  expect(events).toEqual([["doc.set", 1]]);
  expect(await service.read("other")).toEqual(other);
  expect([...terminals.values()].map(({ state }) => state)).toEqual(["live", "live", "live"]);
});

test("a detached session previews and stops the same process without launching or placing it again", async () => {
  const { service, events, terminals } = fixture();
  await service.close({ spaceId: "demo", baseVersion: 1, selection: { kind: "pane", tab: "one", leaf: "pane-one" }, terminate: false }, never);
  const request = { spaceId: "demo", baseVersion: 2, selection: { kind: "session" as const, id: "session-one" } };
  const preview = await service.previewClose(request, true);
  expect(preview.terminals.map(({ address, action }) => [address, action])).toEqual([
    ["box/t1", "terminate"],
    ["box/t2", "terminate"],
  ]);
  expect(events).toEqual([["doc.set", 1]]);
  const result = await service.close({ ...request, confirmation: preview.confirmation, terminate: true }, never);
  expect(result.layout.tabs).toEqual([layout.tabs[1]]);
  expect(result.results.map(({ address, state }) => [address, state])).toEqual([
    ["box/t1", "ended"],
    ["box/t2", "ended"],
  ]);
  expect(terminals.get("box/t3")?.state).toBe("live");
});

test("park and keep change only the verified terminal flag while keeping its process identity", async () => {
  const { service, events } = fixture();
  const parked = await service.place({ spaceId: "demo", baseVersion: 1, sessionId: "session-one", position: { kind: "park", tab: "one", leaf: "pane-one" } }, never);
  expect(parked.layout.tabs.map(({ id }) => id)).toEqual(["two"]);
  const placed = await service.place({ spaceId: "demo", baseVersion: 2, sessionId: "session-one", position: { kind: "keep", target: { kind: "tab" }, placementId: "parked" } }, never);
  expect(placed.layout.tabs[1]?.pane).toMatchObject({ sessionId: "session-one" });
  expect(events).toEqual([
    ["doc.set", 1],
    ["terminal.keep", false],
    ["doc.set", 2],
    ["terminal.keep", true],
  ]);
});
