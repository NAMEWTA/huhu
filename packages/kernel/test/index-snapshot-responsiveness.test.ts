import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { cli, fixture, policy } from "./search-restricted-fixture.js";

const workspace = () => mkdtempDisposableSync(path.join(tmpdir(), "huhu-index-snapshot-"));
type Setup = Awaited<ReturnType<typeof fixture>>;
function snapshot(f: Setup, signal?: AbortSignal) {
  return f.guarded.call(
    "web:index-snapshot",
    { capability: "vault.indexSnapshot", input: {}, requestId: randomUUID() },
    signal,
    cli.subject,
  );
}

// Arm from inside the first real path check. A yield before filtering or
// after all rows have already been read cannot satisfy this observation.
function duringFilter(f: Setup, act: () => void) {
  const create = f.gate.guard.bind(f.gate);
  let checks = 0;
  let interruptedAt: number | undefined;
  let live = true;
  f.gate.guard = (...args) => {
    const guard = create(...args);
    const allow = guard.allowPath;
    guard.allowPath = (...params) => {
      if (++checks === 1)
        setImmediate(() => {
          if (!live) return;
          interruptedAt = checks;
          act();
        });
      return allow(...params);
    };
    return guard;
  };
  return () => {
    live = false;
    return { checks, interruptedAt };
  };
}

test("Web 大树首筛中让出事件循环，保持授权、原序、隐藏修订及两轮交付", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 300);
  try {
    const first = f.docs[0]!.path;
    const visits: number[] = [];
    const observe = duringFilter(f, () => {});
    const project = f.gate.project.bind(f.gate);
    f.gate.project = (...args) => {
      const result = project(...args);
      if (args[1] === "vault.indexSnapshot") visits.push(observe().checks);
      return result;
    };
    const result = await snapshot(f);
    const count = f.index.entries().length;
    expect(observe().interruptedAt).toBeGreaterThan(0);
    expect(observe().interruptedAt).toBeLessThan(count);
    const checked = observe().checks;
    const guard = f.gate.guard(cli);
    const entries = f.index.entries().filter((entry) => guard.allowPath(entry.path));
    expect(entries.some((entry) => entry.path === first)).toBe(true);
    expect(entries.length).toBeLessThan(count);
    expect(visits).toEqual([count + entries.length, count + 2 * entries.length]);
    expect(checked).toBe(count + 2 * entries.length);
    expect(result).toEqual({ ok: true, data: { revision: 0, entries } });
  } finally {
    await f.index.close();
  }
});

test("Web 大树首筛中解除授权或断开时终止，不能交付先前筛出的行", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 300);
  try {
    const prior = f.gate.guard;
    for (const change of ["scope", "cancel"]) {
      const ac = new AbortController();
      f.config.state = policy(100);
      const observe = duringFilter(f, () => {
        if (change === "scope") f.config.state = policy(0);
        else ac.abort();
      });
      const result = await snapshot(f, ac.signal);
      const progress = observe();
      expect(result.ok).toBe(false);
      expect(result).not.toHaveProperty("data");
      expect(progress.interruptedAt).toBeLessThan(f.index.entries().length);
      expect(progress.checks).toBe(progress.interruptedAt);
      f.gate.guard = prior;
    }
  } finally {
    await f.index.close();
  }
});

test("Web 大树首筛时外部移除已筛行，返回重新读取的完整树", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 300);
  try {
    f.config.state = policy(100);
    const file = f.docs[0]!.path;
    const observe = duringFilter(f, () => {
      unlinkSync(path.join(dir.path, file));
      f.index.refreshPaths([file]);
    });
    const result = await snapshot(f);
    expect(observe().interruptedAt).toBeLessThan(f.docs.length);
    expect(f.index.entry(file)).toBeUndefined();
    expect(result).toEqual({ ok: true, data: { revision: 0, entries: f.index.entries() } });
  } finally {
    await f.index.close();
  }
});

test("Web 大树首筛时无修订变化的动态授权恢复，不缺失前批文件", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path, 300);
  try {
    let visible = false;
    const state = policy(100);
    f.config.state = { ...state, paths: state.paths.map((rule) => ({ ...rule, current: () => visible })) };
    const observe = duringFilter(f, () => {
      visible = true;
    });
    const result = await snapshot(f);
    expect(observe().interruptedAt).toBeLessThan(f.docs.length);
    expect(result).toEqual({ ok: true, data: { revision: 0, entries: f.index.entries() } });
  } finally {
    await f.index.close();
  }
});

test("Web 索引快照首次投影后动态撤权，真实分发器第二次交付不再包含原行", async () => {
  using dir = workspace();
  await using f = await fixture(dir.path);
  try {
    const target = f.docs[0]!.path;
    const rows = f.index.entries();
    expect(rows.some((entry) => entry.path === target)).toBe(true);
    let allowed = true;
    f.config.state = { ...policy(100), allowUnregistered: (file) => file !== target || allowed };
    const project = f.gate.project.bind(f.gate);
    const visits: unknown[] = [];
    f.gate.project = (...args) => {
      const result = project(...args);
      if (args[1] === "vault.indexSnapshot") {
        visits.push(result);
        allowed = false;
      }
      return result;
    };
    const result = await snapshot(f);
    const filtered = { revision: 0, entries: rows.filter((entry) => entry.path !== target) };
    expect(visits).toEqual([{ revision: 0, entries: rows }, filtered]);
    expect(result).toEqual({ ok: true, data: filtered });
  } finally {
    await f.index.close();
  }
});
