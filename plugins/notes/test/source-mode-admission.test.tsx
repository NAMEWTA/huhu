// @vitest-environment jsdom
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { DocumentSession } from "../src/ui/documents/DocumentSession";
import { useFlushedMode } from "../src/ui/documents/useFlushedMode";

type Mode = "live" | "source" | "preview";
function pending<T>() {
  let resolve!: (v: T) => void, reject!: (e: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { resolve, reject, promise };
}
const clean: (() => void)[] = [];
afterEach(() => {
  for (const f of clean.splice(0)) f();
});

function setup(admit: (mode: Mode) => Promise<void> | undefined) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const flush = vi.fn(async (_opts: { untilClean: boolean }) => true);
  const prepare = vi.fn((_mode: Mode) => {});
  let session = { flush } as unknown as DocumentSession;
  let api!: ReturnType<typeof useFlushedMode<Mode>>;
  function Form() {
    const state = useFlushedMode<Mode>("live", session, { admit, prepare });
    useLayoutEffect(() => {
      api = state;
    });
    return <div data-mode={state.mode}>{state.mode}</div>;
  }
  act(() => root.render(<Form />));
  clean.push(() => {
    act(() => root.unmount());
    container.remove();
  });
  return {
    read: () => api,
    flush,
    prepare,
    replaceSession() {
      session = { flush } as unknown as DocumentSession;
      act(() => root.render(<Form />));
    },
  };
}

it("keeps the real current mode; only the last accepted request flushes the latest editable contents", async () => {
  const code = pending<void>(),
    calls: string[] = [],
    x = setup((next) => (next === "source" ? code.promise : undefined));
  let buffer = "before";
  x.flush.mockImplementation(async ({ untilClean }) => {
    calls.push(`flush:${untilClean}:${buffer}`);
    return true;
  });
  x.prepare.mockImplementation((m) => {
    calls.push(`anchor:${m}:${buffer}`);
  });
  let one!: Promise<boolean>, two!: Promise<boolean>;
  act(() => {
    one = x.read().changeMode("source");
    two = x.read().changeMode("source");
  });
  expect(x.flush).not.toHaveBeenCalled();
  expect(x.read().mode).toBe("live");
  buffer = "typed while loading";
  await act(async () => {
    code.resolve();
    expect(await one).toBe(false);
    expect(await two).toBe(true);
  });
  expect(calls).toEqual(["flush:true:typed while loading", "anchor:source:typed while loading"]);
  expect(x.read().mode).toBe("source");
});

it("cancel, a different mode, automatic mode assignment, or session replacement rejects late code", async () => {
  for (const reason of ["cancel", "preview", "auto", "session"] as const) {
    const code = pending<void>(),
      x = setup((next) => (next === "source" ? code.promise : undefined));
    let request!: Promise<boolean>;
    act(() => {
      request = x.read().changeMode("source");
    });
    await act(async () => {
      if (reason === "cancel") x.read().cancelAdmission();
      else if (reason === "preview") await x.read().changeMode("preview");
      else if (reason === "auto") x.read().setMode("preview");
      else x.replaceSession();
    });
    await act(async () => {
      code.resolve();
      expect(await request).toBe(false);
    });
    expect(x.read().mode).toBe(reason === "auto" || reason === "preview" ? "preview" : "live");
    expect(x.prepare.mock.calls.some(([m]) => m === "source")).toBe(false);
  }
});

it("code failure is not a save failure; retry uses the same transition and cannot bypass a failed save", async () => {
  let code = pending<void>();
  const x = setup((next) => (next === "source" ? code.promise : undefined));
  let req!: ReturnType<ReturnType<typeof x.read>["requestMode"]>;
  act(() => {
    req = x.read().requestMode("source");
  });
  await act(async () => {
    code.reject(new Error("offline"));
    expect(await req).toBe("admission-failed");
  });
  expect(x.read().admission).toEqual({ mode: "source", state: "failed" });
  expect(x.flush).not.toHaveBeenCalled();
  expect(x.read().mode).toBe("live");
  code = pending();
  x.flush.mockResolvedValue(false);
  act(() => {
    req = x.read().requestMode("source");
  });
  await act(async () => {
    code.resolve();
    expect(await req).toBe("save-failed");
  });
  expect(x.read().admission).toBeNull();
  expect(x.read().mode).toBe("live");
  expect(x.prepare).not.toHaveBeenCalled();
});
