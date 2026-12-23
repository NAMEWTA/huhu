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
  const client = {
    async call(
      method: string,
      params: { value?: typeof document; version?: number; terminal?: string; keep?: boolean },
    ) {
      if (method === "doc.get") return { version, value: document };
      if (method === "doc.set") {
        events.push([method, params.version!]);
        if (rejectCas) {
          rejectCas = false;
          version++;
          document = { ...document, revisions: { ...document.revisions, demo: version } };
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
        if (params.terminal === unavailable) throw new Error("reply lost");
        for (const [address, terminal] of terminals) {
          if (params.terminal === address || (terminal.parent && params.terminal === `box/${terminal.parent}`))
            terminals.set(address, { ...terminal, state: "finished" });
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
      recordWorkspaceExit: () => {},
      async workspaceTerminalFacts() {
        return {
          client,
          terminals,
          roots: new Map([
            [
              "session-one",
              {
                record: { terminalId: "box/t1", name: "root", state: "running" },
                terminal: terminals.get("box/t1"),
                generation,
              },
            ],
            [
              "session-two",
              {
                record: { terminalId: "box/t3", name: "second", state: "running" },
                terminal: terminals.get("box/t3"),
                generation: "other",
              },
            ],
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
  expect(first.layout.tabs).toEqual([
    { id: first.tab, pane: { kind: "leaf", id: first.leaf, sessionId: "first-shell" } },
  ]);
  const selection = { kind: "space" as const };
  expect(await service.previewClose({ spaceId: "new-space", baseVersion: 0, selection }, true)).toMatchObject({
    tabs: 0,
  });
  const saved = await service.update("new-space", 0, first.layout, never);
  expect(
    await service.previewClose({ spaceId: "new-space", baseVersion: saved.version, selection }, true),
  ).toMatchObject({ tabs: 1 });
});

test("任一成员只读时整组拒绝，不写布局也不结束子进程", async () => {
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
      { address: "box/t3", action: "blocked", ownership: "observer" },
    ],
  });
  await expect(service.close({ ...input, confirmation: preview.confirmation }, never)).rejects.toMatchObject({
    code: "PERMISSION_DENIED",
  });
  expect(events).toEqual([]);
  expect(terminals.get("box/t3")?.state).toBe("live");
});

test("代际或受影响子进程变化时不执行终止", async () => {
  for (const change of ["process", "child"] as const) {
    const { service, events, changeProcess, terminals } = fixture();
    const { confirmation } = await service.previewClose(input, true);
    if (change === "process") changeProcess();
    if (change === "child") terminals.set("box/t4", live("box/t4", 4, "t1"));
    await expect(service.close({ ...input, confirmation }, never)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(events).toEqual([]);
  }
});

test("reports verified root and child exits when another requested terminal remains alive", async () => {
  const { service, loseReply } = fixture();
  const { confirmation } = await service.previewClose(input, true);
  loseReply("box/t3");
  const result = await service.close({ ...input, confirmation }, never);
  expect(result.layout.tabs).toEqual([layout.tabs[1]]);
  expect(result).toMatchObject({
    results: [
      { address: "box/t1", state: "ended" },
      { address: "box/t2", state: "ended" },
      { address: "box/t3", state: "running" },
    ],
  });
});

test("终态提交冲突仅重读布局，关闭最后一项后重进为空", async () => {
  const { service, events, conflict } = fixture();
  const { confirmation } = await service.previewClose(input, true);
  conflict();
  const result = await service.close({ ...input, confirmation }, never);
  expect(events).toEqual([
    ["terminal.kill", "box/t1"],
    ["terminal.kill", "box/t3"],
    ["doc.set", 1],
    ["doc.set", 2],
  ]);
  expect(result.layout.tabs).toEqual([]);
  expect((await service.read("demo")).layout.tabs).toEqual([]);
  expect((await service.read("other")).layout).toEqual(layout);
});

test("重进只对账已结束的原进程，不重发终止", async () => {
  const { service, events, terminals } = fixture();
  terminals.set("box/t3", { ...terminals.get("box/t3")!, state: "finished" });
  const { confirmation } = await service.previewClose(input, true);
  const result = await service.close({ ...input, confirmation, inspect: true }, never);
  expect(events).toEqual([["doc.set", 1]]);
  expect(result.layout.tabs).toEqual([layout.tabs[0]]);
});

test("会话关闭同时取证原进程与子进程", async () => {
  const { service, events, terminals } = fixture();
  const request = { spaceId: "demo", baseVersion: 1, selection: { kind: "session" as const, id: "session-one" } };
  const preview = await service.previewClose(request, true);
  expect(preview.terminals.map(({ address, action }) => [address, action])).toEqual([
    ["box/t1", "terminate"],
    ["box/t2", "terminate"],
  ]);
  expect(events).toEqual([]);
  const result = await service.close({ ...request, confirmation: preview.confirmation }, never);
  expect(result.layout.tabs).toEqual([layout.tabs[1]]);
  expect(result.results.map(({ address, state }) => [address, state])).toEqual([
    ["box/t1", "ended"],
    ["box/t2", "ended"],
  ]);
  expect(terminals.get("box/t3")?.state).toBe("live");
});

test("空布局直接插入首个真实标签，同代重复打开不重写，拒绝替换代次", async () => {
  const { service, events } = fixture();
  const open = {
    spaceId: "new-space",
    baseVersion: 0,
    sessionId: "session-one",
    generation: "original",
    placementId: "assigned",
  };
  const first = await service.place(open, never);
  expect(first.layout.tabs).toHaveLength(1);
  expect(first.layout.tabs[0]?.pane).toMatchObject({ sessionId: open.sessionId });
  expect(await service.place(open, never)).toEqual(first);
  await expect(service.place({ ...open, generation: "stale" }, never)).rejects.toMatchObject({
    code: "PERMISSION_DENIED",
  });
  expect(events).toEqual([
    ["doc.set", 1],
    ["terminal.keep", true],
  ]);
});
