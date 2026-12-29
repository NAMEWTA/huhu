import { types } from "node:util";
import { type KnowledgeScope } from "@huhu/contracts";
import { normalizeRelPath, type SearchAccess } from "@huhu/vault";
import { knowledgePathKey as KEY, type SearchPathSyntaxMemo } from "./search-path-syntax.js";
import { type Purpose } from "./knowledge-binding.js";

type ObserveBytes = (relative: string, sha256: string) => void;
type SearchObservation = {
  digest?: string;
  mismatch: boolean;
  observe: ObserveBytes;
};
export type SearchCheck = {
  relative: string;
  syntaxMemo?: SearchPathSyntaxMemo | undefined;
  normalized?: string;
  initial?: string;
  access?: SearchAccess;
  observation?: SearchObservation;
  dynamic: boolean;
};

// Record the same current document observations only when the existing
// dynamic callback is supplied this parameter. One callback and its
// accumulator belong to exactly one searchIdentity invocation.
export function bytesObserver(check: SearchCheck): ObserveBytes {
  if (check.observation) return check.observation.observe;
  const { relative } = check;
  const observation: SearchObservation = {
    mismatch: false,
    observe: (path, value) => {
      if (path !== relative) return;
      if (observation.digest !== undefined && observation.digest !== value) observation.mismatch = true;
      observation.digest = value;
    },
  };
  check.observation = observation;
  return observation.observe;
}
export type KnowledgePathRule = {
  path: string;
  id?: string;
  scope: KnowledgeScope;
  purposes: readonly Purpose[];
  state: "admitted" | "pending" | "withdrawn";
  /** Bind generic file reads to a specific accepted set of bytes. */
  current?: (observe?: ObserveBytes) => boolean;
  /** The local owner may edit this exact file independently of its accepted knowledge revision. */
  ownerEditable?: boolean;
  /** An unpublished local edit may acknowledge only its exact on-disk version. */
  confirmsDraft?: (version: string) => boolean;
  externalRestricted?: () => boolean;
  /** Recheck the actual reader and purpose against the dependencies of this revision. */
  permits?: (purpose: Purpose, scopeAllowed: (scope: KnowledgeScope) => boolean, owner: boolean) => boolean;
  revision?: string;
  forgettable?: () => boolean;
};

export interface KnowledgeAccessState {
  active: boolean;
  available: boolean;
  revision?: number;
  policyEpoch?: number;
  deletionEpoch?: number;
  roots: readonly string[];
  sourceDirectories?: readonly (string | null)[];
  paths: readonly KnowledgePathRule[];
  allowUnregistered?: (path: string, linked: (path: string) => boolean, observe?: ObserveBytes) => boolean;
  scopedSources?: readonly { id: string; scope: KnowledgeScope; purposes: readonly Purpose[] }[];
  grants: readonly { subject: string; scope: KnowledgeScope; purposes: readonly Purpose[] }[];
}
// Membership means the authoritative producer supplied a fresh immutable
// logical-rule snapshot, never that any reader or file was authorized.
const publishedSearchPolicies = new WeakSet<KnowledgeAccessState>();

/** Provider-only contract: publish newly parsed, owned logical policy facts.
 * Dynamic byte/purpose callbacks stay intact. Clone and freeze the exact facts
 * used by logical denial; all future calls still load a new state and grants.
 * Providers not using this contract retain the original dynamic path checks. */
export function publishKnowledgeSearchRules(state: KnowledgeAccessState): KnowledgeAccessState {
  const scope = (value: KnowledgeScope) => Object.freeze({ ...value });
  const paths = state.paths.map((rule) =>
    Object.freeze({ ...rule, scope: scope(rule.scope), purposes: Object.freeze([...rule.purposes]) }),
  );
  const grants = state.grants.map((grant) =>
    Object.freeze({ ...grant, scope: scope(grant.scope), purposes: Object.freeze([...grant.purposes]) }),
  );
  const snapshot = Object.freeze({ ...state, paths: Object.freeze(paths), grants: Object.freeze(grants) });
  publishedSearchPolicies.add(snapshot);
  return snapshot;
}

function isPublishedSearchPolicy(state: KnowledgeAccessState) {
  return publishedSearchPolicies.has(state);
}
// Compare the current own enumerable fields in both directions; do not cache
// an access decision or assume today's five scope fields are exhaustive.
function scopeFieldsMatch(left: KnowledgeScope, right: KnowledgeScope): boolean {
  for (const key in left) {
    if (Object.hasOwn(left, key)) {
      const field = key as keyof KnowledgeScope;
      if (left[field] !== right[field]) return false;
    }
  }
  return true;
}

export function matchingScope(scope: KnowledgeScope, grant: KnowledgeScope): boolean {
  return scopeFieldsMatch(scope, grant) && scopeFieldsMatch(grant, scope);
}

/**
 * Conservative proof that the original scope snapshot contains only ordinary
 * static data. Inspect descriptors, never invoke an accessor to qualify a
 * shortcut. Shared data leaves are fine; exotic shapes, dynamic callbacks
 * and cyclic structure take the original per-path route.
 */
function plainSearchPolicy(value: unknown, active = new WeakSet<object>(), done = new WeakSet<object>()): boolean {
  if (value === null || value === undefined || ["string", "number", "boolean"].includes(typeof value)) return true;
  if (typeof value !== "object" || types.isProxy(value)) return false;
  if (active.has(value)) return false;
  if (done.has(value)) return true;
  const prototype = Object.getPrototypeOf(value);
  const array = Array.isArray(value);
  if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) return false;
  active.add(value);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string" || (array && key !== "length" && !/^(?:0|[1-9][0-9]*)$/.test(key))) return false;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor) || !plainSearchPolicy(descriptor.value, active, done)) return false;
  }
  active.delete(value);
  done.add(value);
  return true;
}
// 只保存路径与顺序。索引中没有主体、授权结论或绑定旧快照的函数。
export function describePaths(state: KnowledgeAccessState) {
  const roots = state.roots.map(KEY);
  const sourceDirectories = state.sourceDirectories?.map((dir) => (dir === null ? null : KEY(dir))) ?? [];
  const rules = state.paths.map((rule, order) => ({ key: KEY(rule.path), order }));
  const exact = new Map<string, typeof rules>();
  const registered = new Set<string>();
  for (const entry of rules) {
    registered.add(state.paths[entry.order]!.path);
    const bucket = exact.get(entry.key);
    if (bucket) bucket.push(entry);
    else exact.set(entry.key, [entry]);
  }
  return { roots, sourceDirectories, rules, exact, registered };
}

export const atOrUnder = (entry: string, base: string) => entry === base || entry.startsWith(base + "/");

// The path index can span guards. Permission decisions and ancestor caches cannot.
export function searchPathChecks(
  state: KnowledgeAccessState,
  { roots, rules, exact }: ReturnType<typeof describePaths>,
  selected: readonly string[],
  restricted: boolean,
  allowScope: (scope: KnowledgeScope, purpose: Purpose) => boolean,
) {
  const folders = new Map<string, typeof rules>();
  const matching = (candidate: string, subtree: boolean, knownParent?: string) => {
    if (subtree) return rules.filter(({ key }) => atOrUnder(candidate, key) || atOrUnder(key, candidate));
    const parent = knownParent ?? candidate.slice(0, Math.max(0, candidate.lastIndexOf("/")));
    let ancestors = folders.get(parent);
    if (!ancestors) {
      ancestors = [];
      for (let key = parent; key;) {
        const entries = exact.get(key);
        if (entries) ancestors.push(...entries);
        const separator = key.lastIndexOf("/");
        if (separator < 0) break;
        key = key.slice(0, separator);
      }
      ancestors.sort((a, b) => a.order - b.order);
      folders.set(parent, ancestors);
    }
    const direct = exact.get(candidate);
    if (!direct) return ancestors;
    return ancestors.length ? [...ancestors, ...direct].sort((a, b) => a.order - b.order) : direct;
  };
  const deniesLogical = ({ order }: { order: number }, purpose: Purpose) => {
    const rule = state.paths[order]!;
    return rule.state !== "admitted" || !rule.purposes.includes(purpose) || !allowScope(rule.scope, purpose);
  };
  // Guard-local structural proofs only. Published rules can still contain dynamic byte callbacks.
  let staticInputs: boolean | undefined;
  let plainRules: boolean | undefined;
  const staticSearchPolicy = (allowPublishedRules: boolean) => {
    if (!restricted) return false;
    try {
      staticInputs ??= Number.isSafeInteger(state.revision) && plainSearchPolicy(selected);
      if (!staticInputs) return false;
      if (allowPublishedRules && isPublishedSearchPolicy(state) && Object.isFrozen(selected)) return true;
      return (plainRules ??= plainSearchPolicy(state));
    } catch {
      return false;
    }
  };
  const searchParentDenied = (relative: string): boolean => {
    try {
      if (!staticSearchPolicy(true) || normalizeRelPath(relative) !== relative) return false;
      const key = KEY(relative);
      // All logical names under a managed root need a rule on the path or in its
      // subtree. With an empty rule set no alias or descendant can supply one.
      if (!rules.length) return roots.some((root) => atOrUnder(key, root));
      return matching(key, false).some((entry) => deniesLogical(entry, "recall"));
    } catch {
      return false;
    }
  };
  return { matching, deniesLogical, searchParentDenied, canSliceSearch: () => staticSearchPolicy(false) };
}
