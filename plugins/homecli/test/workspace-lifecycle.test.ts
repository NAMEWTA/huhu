import { expect, test } from "vitest";
import { WorkspaceLayoutService } from "../src/engine/workspace-layout.js";
import type { Terminal } from "../src/engine/launch-binding.js";
import type { SpaceLayout } from "../src/shared/workspace-layout.js";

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
  let document = { format: 1, spaces: { demo: layout }, revisions: { demo: version } };
  const events: [string, string | number | boolean][] = [];
  const terminals = new Map([
    ["box/t1", live("box/t1", 1)],
    ["box/t2", live("box/t2", 2, "t1")],
    ["box/t3", live("box/t3", 3)],
  ]);
  let generation = "original";
  let rejectCas = false;
  let otherController = false;
  const client = {
    async call(method: string, params: { value?: typeof document; version?: number; terminal?: string; keep?: boolean }) {
      if (method === "doc.get") return { version, value: document };
      if (method === "doc.set") {
        events.push([method, params.version!]);
        if (rejectCas) {
          version++;
          document = { ...document, revisions: { demo: version }, spaces: { demo: layout } };
          throw new Error("version conflict");
        }
        expect(params.version).toBe(version);
        version++;
        document = params.value!;
        return { version };
      }
      if (method === "terminal.get") return terminals.get(params.terminal!);
      if (method === "terminal.keep") {
        events.push([method, params.keep!]);
        return {};
      }
      if (method === "terminal.kill") {
        events.push([method, params.terminal!]);
        return { ...terminals.get(params.terminal!), state: "finished" };
      }
      throw new Error(method);
    },
  };
  const service = new WorkspaceLayoutService({
    documentName: "fixture",
    core: async () => client,
    spaces: { get: () => ({ id: "demo" }) },
    sessions: {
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
  };
}

const input: Parameters<WorkspaceLayoutService["previewClose"]>[0] = {
  spaceId: "demo",
  baseVersion: 1,
  selection: { kind: "tabs", ids: ["one", "two"] },
};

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
