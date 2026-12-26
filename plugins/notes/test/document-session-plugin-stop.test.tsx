// @vitest-environment jsdom
import { EngineProvider, queryKey, useEngine, useQueryClient } from "@huhu/workbench";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import {
  DocumentSessionConnection,
  documentSessions,
  useDocumentSession,
  useNoteWriteAccess,
} from "../src/ui/documents/useDocumentSession.js";

const vaultId = "synthetic-notes-stop";
let path: string;
const session = () => documentSessions.get(vaultId, path)!;

function Body() {
  const { session, snap } = useDocumentSession(path, false);
  const { notice } = useNoteWriteAccess(session);
  const engine = useEngine();
  const queries = useQueryClient();
  const state = queries.getQueryState<{ name: string }[]>(
    queryKey(vaultId, "capabilities.discovered", { connection: engine.connectionGeneration }),
  );
  return (
    <output data-testid="body" data-cached={state?.data?.[0]?.name}>
      {snap.loaded ? notice || "可编辑" : "读取中"}
    </output>
  );
}

afterEach(async () => {
  cleanup();
  await waitFor(() => expect(session()).toBeUndefined());
  vi.unstubAllGlobals();
});

test.each([
  ["md", "plugin.stateChanged"],
  ["md", "resync"],
  ["txt", "resync"],
])("%s 的 %s 阻止旧授权写入，重启等待当前列表，其他插件刷新不挡保存", async (suffix, frame) => {
  path = "合成正文." + suffix;
  let socket: WebSocket;
  vi.stubGlobal(
    "WebSocket",
    class {
      constructor() {
        socket = this as unknown as WebSocket;
      }
      close() {}
    },
  );
  const reads: ReturnType<typeof Promise.withResolvers<Response>>[] = [];
  const writes: unknown[] = [];
  let metadataReads = 0;
  const ok = (data: unknown) => Response.json({ ok: true, data });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).endsWith("/api/v1/capabilities?view=names")) {
      const read = Promise.withResolvers<Response>();
      reads.push(read);
      return read.promise;
    }
    const { capability, input } = JSON.parse(String(init.body)) as { capability: string; input: unknown };
    if (capability === "vault.info") {
      metadataReads++;
      return ok({ id: vaultId, view: "metadata", readOnly: false });
    }
    if (capability === "notes.read") return ok({ path, text: "原文", version: "v1" });
    if (capability === "notes.draft.get") return ok(null);
    if (capability === "notes.draft.save") return ok({ version: "d1" });
    if (capability === "notes.save") {
      writes.push(input);
      return ok({ version: "v" + (writes.length + 1) });
    }
    throw new Error(capability);
  });
  let seq = 0;
  const change = async (id: string, state: string) => {
    await act(async () => {
      // A filtered workbench rotates its authorization epoch instead of forwarding a Notes change.
      const data = JSON.stringify(
        id === "notes" && frame === "resync"
          ? { seq: 0, type: "resync", epoch: "fixture-" + state }
          : { seq: ++seq, type: "plugin.stateChanged", vaultId, payload: { id, state } },
      );
      socket.onmessage?.(new MessageEvent("message", { data }));
    });
  };
  const grant = async (index: number) => {
    expect(reads).toHaveLength(index + 1);
    await act(async () => reads[index]!.resolve(Response.json([{ name: "notes.save" }])));
  };
  render(
    <EngineProvider endpoint={{ baseUrl: "http://notes.test", vaultId, host: { kind: "desktop", token: "synthetic" } }}>
      <DocumentSessionConnection />
      <Body />
    </EngineProvider>,
  );
  await waitFor(() => expect(reads).toHaveLength(1));
  await grant(0);
  await screen.findByText("可编辑");
  act(() => session().setText("待写原稿"));
  const pending = Promise.withResolvers<void>();
  const detach = session().attachDrainer(() => pending.promise);
  const save = session().flush();
  await change("notes", "disabled");
  if (frame === "resync") await waitFor(() => expect(metadataReads).toBeGreaterThan(1));
  await act(async () => {
    pending.resolve();
    expect(await save).toBe(false);
  });
  detach();
  expect(screen.getByTestId("body").dataset.cached).toBe("notes.save");
  expect(screen.getByTestId("body").textContent).not.toBe("可编辑");
  expect(writes).toEqual([]);
  expect(reads).toHaveLength(2);
  await change("notes", "active");
  await act(async () => {
    reads[1]!.resolve(Response.json([{ name: "notes.save" }]));
    expect(await session().flush()).toBe(false);
  });
  expect(writes).toEqual([]);
  expect(screen.getByTestId("body").textContent).not.toBe("可编辑");
  expect(session().currentText()).toBe("待写原稿");
  await grant(2);
  await screen.findByText("可编辑");
  await change("tasks", "disabled");
  expect(screen.getByTestId("body").textContent).toBe("可编辑");
  await act(async () => {
    expect(await session().flush()).toBe(true);
  });
  expect(writes).toEqual([expect.objectContaining({ text: "待写原稿", expectedVersion: "v1" })]);
  await grant(3);
  expect(reads).toHaveLength(4);
});
