import { expect, test, vi } from "vitest";
import { latestNotesFeatureIntent, notesFeature } from "../src/ui/notes-feature-intent.js";
function gate<T>() {
  let accept!: (v: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((ok, no) => {
    accept = ok;
    reject = no;
  });
  return { promise, accept, reject };
}
test("a pending feature leaves the live document untouched; a newer file intent cancels only publication and still warms reusable code", async () => {
  const code = gate<{ value: number }>(),
    loader = vi.fn(() => code.promise),
    owner = notesFeature(loader),
    intent = latestNotesFeatureIntent();
  const states = ["editable-file"];
  const first = () => states.push("memory");
  const failed = vi.fn();
  intent.run(owner, first, failed);
  intent.run(owner, first, failed);
  expect(states).toEqual(["editable-file"]);
  expect(loader).toHaveBeenCalledTimes(1);
  expect(intent.pending()).toBe(true);
  intent.run(null, () => states.push("new-file"), failed);
  expect(intent.pending()).toBe(false);
  const done = owner.load();
  code.accept({ value: 1 });
  await done;
  expect(states).toEqual(["editable-file", "new-file"]);
  expect(owner.peek()).toEqual({ value: 1 });
  intent.run(owner, first, failed);
  expect(states).toEqual(["editable-file", "new-file", "memory"]);
  expect(failed).not.toHaveBeenCalled();
});
test("a failed actual intent reports once, never commits, retries; a closed scope suppresses both late failure and success", async () => {
  const one = gate<{ value: number }>(),
    two = gate<{ value: number }>(),
    owner = notesFeature(
      vi
        .fn()
        .mockImplementationOnce(() => one.promise)
        .mockImplementationOnce(() => two.promise),
    );
  const a = latestNotesFeatureIntent(),
    b = latestNotesFeatureIntent(),
    committed = vi.fn(),
    err = vi.fn(),
    inactiveErr = vi.fn();
  a.run(owner, committed, err);
  b.run(owner, committed, inactiveErr);
  b.cancel();
  const p = owner.load();
  const cause = new Error("unavailable");
  one.reject(cause);
  await expect(p).rejects.toBe(cause);
  expect(err).toHaveBeenCalledExactlyOnceWith(cause);
  expect(inactiveErr).not.toHaveBeenCalled();
  expect(committed).not.toHaveBeenCalled();
  a.run(owner, committed, err);
  const retry = owner.load();
  a.cancel();
  two.accept({ value: 2 });
  await retry;
  expect(committed).not.toHaveBeenCalled();
  b.run(owner, committed, inactiveErr);
  expect(committed).toHaveBeenCalledTimes(1);
});
