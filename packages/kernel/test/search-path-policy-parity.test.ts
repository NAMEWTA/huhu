import { mkdirSync, mkdtempDisposableSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { KnowledgeAccessGate, type KnowledgeAccessState, type KnowledgePathRule } from "../src/knowledge-access.js";
import { createSearchPathSyntaxMemo } from "../src/search-path-syntax.js";

const actor = { caller: "cli", subject: "path-syntax-policy-reader" };
const folder = "Scoped/G1";
const sibling = folder + "/next.md",
  exact = folder + "/child.md";
const own = { scopeId: "scope-a", projectId: "a" },
  other = { scopeId: "scope-b", projectId: "b" };

function trace(root: string, withSyntax: boolean) {
  const make = (file: string, scope = own): KnowledgePathRule => ({
    path: file,
    scope,
    purposes: ["recall"],
    state: "admitted",
  });
  const paths = [make(folder)];
  const selected = [own.scopeId, other.scopeId],
    grant = { ...own };
  const state: KnowledgeAccessState = {
    active: true,
    available: true,
    revision: 1,
    roots: ["Scoped"],
    paths,
    grants: [{ subject: actor.subject, scope: grant, purposes: ["recall"] }],
  };
  const service = new KnowledgeAccessGate(
    root,
    () => state,
    () => selected,
  );
  let guard = service.guard(actor, true),
    memo = withSyntax ? createSearchPathSyntaxMemo() : undefined;
  const refresh = (subject = actor.subject) => {
    guard = service.guard({ caller: "cli", subject }, true);
    // Each distinct vault.search owns a new token; its final delivery checks use that token.
    memo = withSyntax ? createSearchPathSyntaxMemo() : undefined;
  };
  let effectCount = 0;
  const read = (file: string) => {
    const identity = guard.searchIdentity(file, memo);
    if (!identity) return false;
    return {
      path: identity.realRelative,
      dynamic: identity.dynamic,
      bytes: identity.stat.size,
      inode: identity.stat.ino,
    };
  };
  const phases: Array<{
    name: string;
    sibling: ReturnType<typeof read>;
    exact: ReturnType<typeof read>;
    tree: boolean;
    export: boolean;
    callbacks: number;
  }> = [];
  const sample = (name: string) =>
    phases.push({
      name,
      sibling: read(sibling),
      exact: read(exact),
      tree: guard.allowPath(folder, "recall", true),
      export: guard.allowPath(exact, "export", false),
      callbacks: effectCount,
    });

  sample("initial");
  paths.push({ ...make(exact), state: "withdrawn" });
  sample("push same guard");
  refresh();
  sample("push new guard");
  paths[1] = make(exact);
  sample("same path replacement");
  paths.splice(1, 1);
  sample("splice same guard");
  refresh();
  sample("splice new guard");
  Object.assign(grant, other);
  sample("mutated grant");
  Object.assign(grant, own);
  const ordinary = paths[0]!;
  Object.defineProperty(ordinary, "scope", {
    configurable: true,
    enumerable: true,
    get() {
      effectCount++;
      return own;
    },
  });
  sample("own getter after creation");
  paths[0] = new Proxy(ordinary, {
    get(target, key, receiver) {
      if (key === "purposes") effectCount++;
      return Reflect.get(target, key, receiver);
    },
  });
  sample("ordinary provider proxy");
  refresh();
  sample("fresh provider");
  state.paths = new Proxy(paths, {
    get(target, key, receiver) {
      if (key === "0") effectCount++;
      return Reflect.get(target, key, receiver);
    },
  });
  sample("published rules collection");
  refresh();
  sample("fresh collection");
  selected.splice(0, selected.length, other.scopeId);
  sample("unselected scope");
  selected.splice(0, selected.length, own.scopeId);
  refresh("different-reader");
  sample("different reader");
  refresh();
  sample("restored reader");
  return phases;
}

test("仅复用纯路径描述：当前读者、原位策略变化、精确子项和树操作与无语法提示相同", () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-pure-path-policy-"));
  const root = realpathSync(directory.path);
  mkdirSync(path.join(root, folder), { recursive: true });
  writeFileSync(path.join(root, sibling), "next");
  writeFileSync(path.join(root, exact), "child");
  const reference = trace(root, false),
    candidate = trace(root, true);
  expect(candidate).toEqual(reference);
  const at = (name: string) => candidate.find((phase) => phase.name === name)!;
  expect(at("initial")).toMatchObject({
    sibling: { path: sibling },
    exact: { path: exact },
    tree: false,
    export: false,
  });
  expect(at("push new guard")).toMatchObject({ sibling: { path: sibling }, exact: false });
  expect(at("same path replacement").exact).toMatchObject({ path: exact });
  expect(at("splice new guard").exact).toMatchObject({ path: exact });
  expect(at("mutated grant").sibling).toBe(false);
  expect(at("own getter after creation").callbacks).toBeGreaterThan(0);
  expect(at("fresh collection").sibling).toMatchObject({ path: sibling });
  expect(at("unselected scope").sibling).toBe(false);
  expect(at("different reader").sibling).toBe(false);
  expect(at("restored reader").sibling).toMatchObject({ path: sibling });
});
