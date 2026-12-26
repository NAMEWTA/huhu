// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AgentsTextViewer } from "../src/ui/viewers/AgentsTextViewer.js";

type Event = { type: string; payload: Record<string, string> };
const fixture = vi.hoisted(() => ({
  engine: { vaultId: "vault", call: vi.fn() },
  emit: vi.fn<(event: Event) => void>(),
}));
vi.mock("@huhu/workbench", () => ({
  useEngine: () => fixture.engine,
  useEngineEventStreamState: () => "connected",
  useEngineEvents: (handler: (event: Event) => void) => fixture.emit.mockImplementation(handler),
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
}));
vi.mock("../src/ui/documents/useDocumentSession.js", () => ({ documentSessions: { get: () => undefined } }));
const path = ".agents/手册.md";
const inspect = "vault.agents.inspectPreview";
const text = "vault.agents.readText";
beforeEach(() => {
  fixture.engine.call.mockReset().mockImplementation(async (name: string) => {
    if (name === inspect) return { kind: "text", path, name: "手册.md", origin: "bundled" };
    if (name === text) return { path, origin: "bundled", readOnly: true, text: "只读技能", version: "v1" };
    throw Error("未知读取");
  });
});
afterEach(cleanup);

test.each([
  { type: "engine.closing", payload: {} },
  { type: "plugin.stateChanged", payload: { id: "notes", state: "disabled" } },
] as Event[])("B06 $type 中止在途检查且不再续读或重启", async (event) => {
  const gate = Promise.withResolvers<unknown>();
  fixture.engine.call.mockReturnValueOnce(gate.promise);
  render(<AgentsTextViewer path={path} />);
  const signal = fixture.engine.call.mock.calls[0]![2].signal as AbortSignal;
  await act(async () => {
    fixture.emit(event);
    gate.resolve({ kind: "text", path, name: "手册.md", origin: "bundled" });
    await gate.promise;
  });
  expect(signal.aborted).toBe(true);
  expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("只读技能")).toBeNull();
  expect((screen.getByRole("button", { name: "刷新内容" }) as HTMLButtonElement).disabled).toBe(true);
  await act(async () => fixture.emit({ type: "plugin.stateChanged", payload: { id: "notes", state: "active" } }));
  if (event.type === "engine.closing") {
    expect(fixture.engine.call).toHaveBeenCalledTimes(1);
  } else {
    await waitFor(() => expect(screen.getByText("只读技能")).toBeTruthy());
    expect(fixture.engine.call.mock.calls.map(([name]) => name)).toEqual([inspect, inspect, text]);
  }
});

test("B06 无关插件不触发专用读取，停用知识库立即收起已读内容", async () => {
  render(<AgentsTextViewer path={path} />);
  await waitFor(() => expect(screen.getByText("只读技能")).toBeTruthy());
  await act(async () => fixture.emit({ type: "plugin.stateChanged", payload: { id: "mail", state: "disabled" } }));
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
  await act(async () => fixture.emit({ type: "plugin.stateChanged", payload: { id: "notes", state: "disabled" } }));
  expect(screen.queryByText("只读技能")).toBeNull();
  expect(fixture.engine.call).toHaveBeenCalledTimes(2);
});
