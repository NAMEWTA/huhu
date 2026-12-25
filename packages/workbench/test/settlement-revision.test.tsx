import { test, expect, vi, onTestFinished } from "vitest";
import { DocumentSession } from "../../../plugins/notes/src/ui/documents/DocumentSession.js";

async function load(autosave = false) {
  const writes: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const doc = new DocumentSession({
    engine: {
      async call<T>(cap: string, input: unknown) {
        if (cap === "notes.read") return { path: "a.md", text: "base", version: "v1" } as T;
        if (cap !== "notes.save") throw Error(cap);
        writes.push((input as { text: string }).text);
        await gate;
        return { version: "v" + (writes.length + 1) } as T;
      },
    },
    id: { path: "a.md", vaultId: "vault", epoch: 1 },
    autosave: () => autosave,
    autosaveMs: 20,
    pollMs: 0,
    browserDraft: { read: () => null, write: () => "d", discard: () => {} },
  });
  onTestFinished(() => {
    release();
    doc.releaseResources();
    vi.useRealTimers();
  });
  await doc.load();
  doc.setText("A1");
  return { doc, writes, release, permit: { revision: doc.getSnapshot().dirtyRevision, current: () => true } };
}

test.each(["drain", "begin", "revert", "revoked"])("结算许可在 %s 变化时不能把过期正文写入队列", async (mode) => {
  const { doc, writes, permit, release } = await load();
  release();
  if (mode === "begin")
    doc.subscribe(() => {
      if (doc.getSnapshot().state === "saving") doc.setText("A2");
    });
  else
    doc.attachDrainer(() => {
      if (mode === "revoked") permit.current = () => false;
      else {
        doc.setText("A2");
        if (mode === "revert") doc.setText("A1");
      }
    });
  expect(await doc.saveRevision(permit)).toBe(false);
  expect(writes).toEqual([]);
  expect(doc.getSnapshot().state).toBe("dirty");
});
test("队列前一笔回执仍被吸收，排队期间用户修改使原许可失效", async () => {
  const { doc, writes, release } = await load();
  const first = doc.save();
  doc.setText("A2");
  const next = doc.saveRevision({ revision: doc.getSnapshot().dirtyRevision, current: () => true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  doc.setText("A3");
  release();
  expect(await first).toBe(true);
  expect(await next).toBe(false);
  expect(writes).toEqual(["A1"]);
  expect(doc.getSnapshot()).toMatchObject({ text: "A3", hasUnsaved: true });
});
test("结算暂缓独立自动保存，释放后仅保存最新代次", async () => {
  vi.useFakeTimers();
  const { doc, writes, release } = await load(true);
  const resume = doc.holdAutosave();
  doc.setText("A2");
  release();
  await vi.advanceTimersByTimeAsync(100);
  expect(writes).toEqual([]);
  resume();
  await vi.advanceTimersByTimeAsync(100);
  expect(writes).toEqual(["A2"]);
});
