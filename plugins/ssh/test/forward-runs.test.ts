import { EventEmitter } from "node:events";
import type { Client } from "ssh2";
import { afterEach, expect, test, vi } from "vitest";
import { ForwardListener } from "../src/engine/forward-listener.js";
import type { ForwardRules } from "../src/engine/forward-rules.js";
import { ForwardRuns } from "../src/engine/forward-runs.js";
import type { ForwardLease, SshManager } from "../src/engine/manager.js";
import type { ForwardRule, ForwardRun } from "../src/shared/forwarding.js";

afterEach(() => vi.restoreAllMocks());

const rule: ForwardRule = {
  id: "rule",
  revision: "revision",
  name: "隧道",
  hostId: "host",
  boundTarget: "route",
  resume: true,
  mode: "local",
  listenPort: 0,
  target: { host: "127.0.0.1", port: 1234 },
};
const revision = { id: rule.id, expectedRevision: rule.revision };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function lease(id: string) {
  const client = new EventEmitter() as Client;
  return {
    id,
    client,
    routeIdentity: rule.boundTarget,
    kind: "dedicated",
    holders: () => 1,
    validate: vi.fn(async () => {}),
    release: vi.fn(),
  } satisfies ForwardLease;
}

async function interrupted() {
  vi.spyOn(ForwardListener.prototype, "open").mockResolvedValue({ device: "local", host: "127.0.0.1", port: 12345 });
  const enabled = vi.spyOn(ForwardListener.prototype, "enable");
  const closed = vi.spyOn(ForwardListener.prototype, "close").mockResolvedValue(undefined);
  const first = lease("original");
  const acquireForward = vi.fn<SshManager["acquireForward"]>().mockResolvedValueOnce(first);
  const states: ForwardRun["state"][] = [];
  const runs: ForwardRuns = new ForwardRuns(
    { require: () => rule } as unknown as ForwardRules,
    { acquireForward } as unknown as SshManager,
    () => states.push(runs.list()[0]!.state),
  );
  await runs.start(revision, new AbortController().signal);
  await vi.waitFor(() => expect(runs.list()[0]?.state).toBe("running"));
  first.client.emit("close");
  await vi.waitFor(() => expect(runs.list()[0]?.state).toBe("interrupted"));
  states.length = 0;
  enabled.mockClear();
  closed.mockClear();
  return { runs, acquireForward, states, enabled, closed };
}

test.each(["acquire", "listen", "validate"])(
  "取消在途隧道恢复（%s）会回收该发生的实例，保留可恢复状态",
  async (phase) => {
    const { runs, acquireForward, states, enabled, closed } = await interrupted();
    const next = lease("replacement");
    const entered = deferred<AbortSignal>();
    const finish = deferred<void>();
    if (phase === "listen") {
      vi.mocked(ForwardListener.prototype.open).mockImplementationOnce(async (signal) => {
        entered.resolve(signal);
        await finish.promise;
        signal.throwIfAborted();
        return { device: "local", host: "127.0.0.1", port: 12345 };
      });
    }
    acquireForward.mockImplementationOnce(async (_id, _target, signal) => {
      if (phase === "acquire") {
        entered.resolve(signal);
        await finish.promise;
      } else if (phase === "validate") {
        next.validate.mockImplementationOnce(async () => {
          entered.resolve(signal);
          await finish.promise;
        });
      }
      return next;
    });
    const occurrence = new AbortController();
    const pending = runs.resumeScheduled(revision, occurrence.signal);
    const cancelled = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    const openingSignal = await entered.promise;
    occurrence.abort();
    finish.resolve();
    try {
      await cancelled;
      expect(openingSignal.aborted).toBe(true);
      expect(enabled).not.toHaveBeenCalled();
      expect(closed).toHaveBeenCalledTimes(phase === "acquire" ? 0 : 1);
      expect(next.release).toHaveBeenCalledTimes(1);
      expect(states).not.toContain("running");
      expect(runs.list()[0]).toMatchObject({ state: "interrupted", listener: undefined });
    } finally {
      await runs.stop(revision, new AbortController().signal);
    }
  },
);

test("恢复已发布后，发生信号不会关闭已交接的监听", async () => {
  const { runs, acquireForward, closed } = await interrupted();
  const next = lease("replacement");
  const occurrence = new AbortController();
  acquireForward.mockResolvedValueOnce(next);
  try {
    await expect(runs.resumeScheduled(revision, occurrence.signal)).resolves.toBe(true);
    occurrence.abort();
    expect(acquireForward.mock.calls[1]?.[2].aborted).toBe(false);
    expect(runs.list()[0]?.state).toBe("running");
    expect(closed).not.toHaveBeenCalled();
  } finally {
    await runs.stop(revision, new AbortController().signal);
  }
});

test("取消计划发生不会接管已有的手动恢复", async () => {
  const { runs, acquireForward } = await interrupted();
  const next = lease("manual");
  const opening = deferred<ForwardLease>();
  acquireForward.mockReturnValueOnce(opening.promise);
  const manual = new AbortController();
  const occurrence = new AbortController();
  await runs.start(revision, manual.signal, true);
  const pending = runs.resumeScheduled(revision, occurrence.signal);
  const cancelled = expect(pending).rejects.toMatchObject({ name: "AbortError" });
  await Promise.resolve();
  occurrence.abort();
  manual.abort();
  opening.resolve(next);
  try {
    await cancelled;
    expect(acquireForward).toHaveBeenCalledTimes(2);
    expect(acquireForward.mock.calls[1]?.[2].aborted).toBe(false);
    await vi.waitFor(() => expect(runs.list()[0]?.state).toBe("running"));
  } finally {
    await runs.stop(revision, new AbortController().signal);
  }
});
