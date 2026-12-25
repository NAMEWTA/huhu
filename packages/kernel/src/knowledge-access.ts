import { lstatSync, realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import { types } from "node:util";
import path from "node:path";
import {
  archiveSegments,
  decodeKnowledgeRef,
  KNOWLEDGE_BASE,
  KNOWLEDGE_ROOTS,
  isKnowledgeWikiPath,
  errors,
  KnowledgePurpose,
  KnowledgeRef,
  type KnowledgeScope,
  type McpSessionIdentity,
} from "@huhu/contracts";
import { normalizeRelPath, searchFileKey, type SearchAccess } from "@huhu/vault";
import { z } from "zod";
import { describeSearchPath, knowledgePathKey as KEY, type SearchPathSyntaxMemo } from "./search-path-syntax.js";

type ObserveBytes = (relative: string, sha256: string) => void;
type SearchObservation = {
  digest?: string;
  mismatch: boolean;
  observe: ObserveBytes;
};
type SearchCheck = {
  relative: string;
  syntaxMemo?: SearchPathSyntaxMemo | undefined;
  access?: SearchAccess;
  observation?: SearchObservation;
  dynamic: boolean;
};

// Record the same current document observations only when the existing
// dynamic callback is supplied this parameter. One callback and its
// accumulator belong to exactly one searchIdentity invocation.
function bytesObserver(check: SearchCheck): ObserveBytes {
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
type Purpose = (typeof KnowledgePurpose.options)[number];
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

export type KnowledgeActor = { caller: string; subject: string; session?: McpSessionIdentity | undefined };
export type KnowledgeBinding = {
  paths: string[];
  ids: string[];
  purpose: Purpose;
  subtree: boolean;
  whole: boolean;
  noteEdit?: true | undefined;
  managedDelete?: true | undefined;
  managedHistory?: true | undefined;
  governedSync?: true | undefined;
  stamp?: string | undefined;
};
export const KnowledgeBindingSchema = z.strictObject({
  paths: z.array(z.string()),
  ids: z.array(z.string()),
  purpose: KnowledgePurpose,
  subtree: z.boolean(),
  whole: z.boolean(),
  noteEdit: z.literal(true).optional(),
  managedDelete: z.literal(true).optional(),
  managedHistory: z.literal(true).optional(),
  governedSync: z.literal(true).optional(),
  stamp: z.string().optional(),
});

const DEFAULT_ROOTS = Object.values(KNOWLEDGE_ROOTS);
const PATH_KEYS = [
  "path",
  "dir",
  "folder",
  "targetDir",
  "notePath",
  "documentPath",
  "templatePath",
  "from",
  "to",
  "rel",
  "sourcePath",
  "originalPath",
];
const ID_KEYS = ["id", "noteId", "documentId", "sourceId", "pageId"];
const VISIBLE_IDS = /^(?:note|src|mem|wiki|evd|clm)-[a-z0-9]+$/;
const DOCUMENT_SURFACES =
  /^(?:vault|notes|comments|folders|archives|history|git|sync|conflicts|knowledge|memory|wiki)\./;
const POLICY = /^knowledge\.policy\./;
const AT_OR_UNDER = (entry: string, base: string) => entry === base || entry.startsWith(base + "/");
const denied = () => errors.notFound("资料不存在或不可访问");
const object = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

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

function matchingScope(scope: KnowledgeScope, grant: KnowledgeScope): boolean {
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

export function noteSaveVersion(data: unknown): string | undefined {
  if (!data || typeof data !== "object" || Object.keys(data).length !== 1 || !("version" in data)) return;
  return typeof data.version === "string" ? data.version : undefined;
}

export function knowledgeSurface(capability: string): boolean {
  return (
    (DOCUMENT_SURFACES.test(capability) && !POLICY.test(capability)) ||
    capability === "home.notes.recent" ||
    capability === "home.summary"
  );
}

export function bindKnowledgeResources(
  capability: string,
  input: unknown,
  write = false,
): KnowledgeBinding | undefined {
  if (!knowledgeSurface(capability)) return;
  const data = object(input) ?? {};
  const paths = PATH_KEYS.flatMap((key) =>
    !(capability === "vault.importPackage" && key === "targetDir") &&
    typeof data[key] === "string" &&
    data[key] &&
    !(key === "dir" && data[key] === ".")
      ? [data[key] as string]
      : [],
  );
  if (Array.isArray(data.paths))
    paths.push(...data.paths.filter((value): value is string => typeof value === "string" && !!value));
  const sourceWrite = capability === "knowledge.sources.configure" || capability === "knowledge.sources.ingest";
  const ids = (sourceWrite ? ID_KEYS.filter((key) => key !== "sourceId") : ID_KEYS).flatMap((key) => {
    const id = data[key];
    return typeof id === "string" && VISIBLE_IDS.test(id) ? [id] : [];
  });
  const history = capability.startsWith("history.");
  const governedSync = /^(?:sync|conflicts)\./.test(capability);
  const whole =
    capability.startsWith("git.") ||
    governedSync ||
    /^(?:comments\.(?:update|delete|relocate)|archives\.(?:export|import|create)|notes\.(?:rename|move)$)/.test(
      capability,
    );
  const ref = KnowledgeRef.safeParse(data.ref).data;
  const supplement =
    capability === "knowledge.search" || capability === "knowledge.read" ? object(data.supplement) : undefined;
  const kind = ref ? decodeKnowledgeRef(ref).kind : object(data.ref)?.kind;
  const evidenceRead =
    capability === "knowledge.sessions.read" ||
    (capability === "knowledge.read" && (kind === "evidence" || (supplement && kind === "source")));
  const contextPurpose = KnowledgePurpose.safeParse(
    capability === "knowledge.context.get" ? data.purpose : supplement?.purpose,
  ).data;
  const purpose =
    capability === "vault.exportPackage" ? "export" : history || evidenceRead ? "evidence" : contextPurpose || "recall";
  return {
    paths,
    ids,
    purpose,
    subtree: (write && !capability.startsWith("notes.draft.")) || history,
    whole,
    ...(governedSync && { governedSync: true as const }),
    ...(capability === "notes.save" && { noteEdit: true as const }),
    ...(capability === "notes.delete" && { managedDelete: true as const }),
    ...(/^history\.(timeline|read|checkpoint)$/.test(capability) && { managedHistory: true as const }),
  };
}

// 只保存路径与顺序。索引中没有主体、授权结论或绑定旧快照的函数。
function describePaths(state: KnowledgeAccessState) {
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

/** Kernel consumes authority through this port even when the producing plugin is disabled. */
export class KnowledgeAccessGate {
  constructor(
    private readonly root: string,
    private readonly load: () => KnowledgeAccessState,
    private readonly externalScopes: () => readonly string[],
  ) {}

  private state(): KnowledgeAccessState {
    try {
      return this.load();
    } catch {
      return { active: true, available: false, roots: DEFAULT_ROOTS, paths: [], grants: [] };
    }
  }

  private descriptors?: { stamp: string; value: ReturnType<typeof describePaths> };

  guard(actor: KnowledgeActor, executing = false) {
    return this.guardState(actor, this.state(), executing);
  }

  private guardState(actor: KnowledgeActor, state: KnowledgeAccessState, executing = false) {
    const owner = actor.caller === "desktop" && actor.subject === "desktop";
    const active = state.active || (!owner && !!state.allowUnregistered);
    const selected = owner ? [] : this.externalScopes();
    const credential = actor.session && `mcp:${actor.session.credentialId}`;
    const grants = owner
      ? []
      : state.grants.filter((grant) => grant.subject === actor.subject || grant.subject === credential);
    const allowScope = (scope: KnowledgeScope, purpose: Purpose = "recall") =>
      state.available &&
      (owner ||
        (!!scope.scopeId &&
          selected.includes(scope.scopeId) &&
          grants.some((grant) => grant.purposes.includes(purpose) && matchingScope(scope, grant.scope))));
    const policyStamp = createHash("sha256")
      .update(
        JSON.stringify([
          actor.subject,
          credential,
          state.available,
          state.policyEpoch ?? 0,
          [...selected].sort(),
          grants,
        ]),
      )
      .digest("hex");
    const stamp = createHash("sha256")
      .update(
        JSON.stringify([
          policyStamp,
          state.deletionEpoch ?? 0,
          state.revision,
          state.roots,
          state.sourceDirectories,
          state.paths.map(({ path, id, scope, state, revision, purposes, ownerEditable }) => [
            path,
            id,
            scope,
            state,
            revision,
            purposes,
            ownerEditable,
          ]),
        ]),
      )
      .digest("hex");
    const reuse = executing && state.available && state.revision !== undefined;
    const value = reuse && this.descriptors?.stamp === stamp ? this.descriptors.value : describePaths(state);
    if (reuse) this.descriptors = { stamp, value };
    const { roots, sourceDirectories, rules, exact, registered } = value;
    const folders = new Map<string, typeof rules>();
    const matching = (candidate: string, subtree: boolean, knownParent?: string) => {
      if (subtree) return rules.filter(({ key }) => AT_OR_UNDER(candidate, key) || AT_OR_UNDER(key, candidate));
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
    const scopedSources = new Map(state.scopedSources?.map((source) => [source.id, source]));
    const deniesLogical = ({ order }: { order: number }, purpose: Purpose) => {
      const rule = state.paths[order]!;
      return rule.state !== "admitted" || !rule.purposes.includes(purpose) || !allowScope(rule.scope, purpose);
    };
    // Qualification lives only in this guard. We neither store decisions
    // across invocations nor infer a current file identity from a policy stamp.
    let staticSearchPolicy: boolean | undefined;
    const searchParentDenied = (relative: string): boolean => {
      if (!active || owner) return false;
      try {
        staticSearchPolicy ??=
          Number.isSafeInteger(state.revision) &&
          plainSearchPolicy(selected) &&
          ((publishedSearchPolicies.has(state) && Object.isFrozen(selected)) || plainSearchPolicy(state));
        if (!staticSearchPolicy || normalizeRelPath(relative) !== relative) return false;
        // Any matching ancestor that is logically denied denies all its
        // canonical immediate children, even if a more specific rule admits
        // them. The original allowPath uses this exact same prerequisite
        // before it checks physical names, bytes or dynamic callbacks.
        return matching(KEY(relative), false).some((entry) => deniesLogical(entry, "recall"));
      } catch {
        return false;
      }
    };
    const visibleRule = (rule: KnowledgePathRule, purpose: Purpose, check?: SearchCheck) => {
      if (check && (rule.current || rule.externalRestricted || rule.permits)) check.dynamic = true;
      if (
        !state.available ||
        rule.state !== "admitted" ||
        (!(owner && rule.ownerEditable && !rule.id?.startsWith("mem-")) &&
          rule.current?.(check?.relative === rule.path ? bytesObserver(check) : undefined) === false)
      )
        return false;
      if (
        !owner &&
        (rule.externalRestricted?.() === true || !rule.purposes.includes(purpose) || !allowScope(rule.scope, purpose))
      )
        return false;
      return rule.permits?.(purpose, (scope) => allowScope(scope, purpose), owner) ?? true;
    };
    const aliases = (
      relative: string,
      normalized = normalizeRelPath(relative),
      initial = KEY(normalized),
      identity?: (value: SearchAccess) => void,
    ) => {
      const absolute = path.join(this.root, normalized);
      if (!active) return [initial];
      try {
        // SearchIdentity visits every visible document before ranking and
        // again at both delivery checks. Use the same native canonicalization
        // as the index byte reader, independently for the file and root on
        // each visit. Never reuse either real path or a prior authorization.
        const canonical = identity ? realpathSync.native : realpathSync;
        const actual = canonical(absolute);
        const root = canonical(this.root);
        // For a search visit on POSIX, the independently resolved absolute
        // strings may exactly equal the original normalized join and root.
        // Only then is the original normalized relative string already the
        // result of path.relative. No realpath, identity or policy is reused.
        const rel =
          identity && path.sep === "/" && root === this.root && actual === absolute
            ? normalized
            : path.relative(root, actual).split(path.sep).join("/");
        if (rel === ".." || rel.startsWith("../") || path.isAbsolute(rel)) return [];
        const info = lstatSync(actual, { bigint: true });
        if ((identity && !info.isFile()) || (info.isFile() && info.nlink > 1n)) return [];
        identity?.({ realRelative: rel, stat: info, dynamic: false });
        // Both real paths and nlink have already been checked on this visit.
        // Only eliminate duplicate *string keys*, never a physical check.
        const physicalKey = rel === normalized ? initial : KEY(rel);
        return physicalKey === initial ? [initial] : [initial, physicalKey];
      } catch (error) {
        return !identity && (error as NodeJS.ErrnoException).code === "ENOENT" ? [initial] : [];
      }
    };
    const checking = new Set<string>();
    const allowPath = (
      relative: string,
      purpose: Purpose = "recall",
      subtree = false,
      check?: SearchCheck,
    ): boolean => {
      if (!active) return true;
      try {
        const syntax = check?.syntaxMemo ? describeSearchPath(relative, check.syntaxMemo) : undefined;
        const normalized = syntax?.normalized ?? normalizeRelPath(relative);
        const initial = syntax?.initial ?? KEY(normalized);
        const logical = matching(initial, subtree, syntax?.parent);
        // Both the logical and physical names must be permitted. A logical denial
        // is final even for a link. An allowed logical name never skips the disk check.
        if (!owner && logical.some((entry) => deniesLogical(entry, purpose))) return false;
        const candidates = aliases(
          relative,
          normalized,
          initial,
          check &&
            ((value) => {
              check.access = value;
            }),
        );
        if (!candidates.length) return false;
        const allowed = candidates.every((candidate) => {
          if (
            AT_OR_UNDER(candidate, KNOWLEDGE_BASE) &&
            (!isKnowledgeWikiPath(candidate) || !roots.some((root) => AT_OR_UNDER(candidate, root)))
          )
            return false;
          if (!state.available) return false;
          const matches = candidate === initial ? logical : matching(candidate, subtree);
          const managed = roots.some(
            (root) => AT_OR_UNDER(candidate, root) || (subtree && AT_OR_UNDER(root, candidate)),
          );
          const governed =
            !owner &&
            (archiveSegments(candidate) !== null || !candidate.split("/").some((segment) => segment.startsWith("."))) &&
            sourceDirectories.some(
              (directory) =>
                directory === null ||
                AT_OR_UNDER(candidate, directory) ||
                (subtree && AT_OR_UNDER(directory, candidate)),
            );
          if (subtree && (managed || governed || matches.length)) return false;
          if (
            managed &&
            !matches.length &&
            !rules.some(
              ({ key, order }) => AT_OR_UNDER(key, candidate) && visibleRule(state.paths[order]!, purpose, check),
            )
          )
            return false;
          if (
            governed &&
            !matches.length &&
            !rules.some(
              ({ key, order }) => AT_OR_UNDER(key, candidate) && visibleRule(state.paths[order]!, purpose, check),
            )
          )
            return false;
          return matches.every(({ order }) => visibleRule(state.paths[order]!, purpose, check));
        });
        if (!allowed) return false;
        if (!state.allowUnregistered || registered.has(relative)) return true;
        if (checking.size > 32 || checking.has(normalized)) return false;
        checking.add(normalized);
        try {
          if (check) check.dynamic = true;
          return state.allowUnregistered(
            normalized,
            (target) => allowPath(target, purpose),
            check && bytesObserver(check),
          );
        } finally {
          checking.delete(normalized);
        }
      } catch {
        return false;
      }
    };
    const allowId = (id: string, purpose: Purpose = "recall") => {
      if (!active) return true;
      if (!state.available) return false;
      const source = scopedSources.get(id);
      if (source) return source.purposes.includes(purpose) && allowScope(source.scope, purpose);
      const matches = state.paths.filter((rule) => rule.id === id);
      if (matches.length)
        return (
          !matches.some((rule) => rule.state === "withdrawn") && matches.some((rule) => allowPath(rule.path, purpose))
        );
      return !/^(?:src|mem|wiki|evd|clm)-/.test(id);
    };
    return {
      active,
      policyEpoch: state.policyEpoch ?? 0,
      deletionEpoch: state.deletionEpoch ?? 0,
      stamp,
      policyStamp,
      allowScope,
      allowForget: (id: string, revision: string) =>
        owner &&
        state.available &&
        state.paths.some((rule) => rule.id === id && rule.revision === revision && rule.forgettable?.() === true),
      allowReceiptId: (id: string) =>
        state.paths.some(
          (rule) =>
            rule.id === id &&
            rule.state === "admitted" &&
            rule.current?.() !== false &&
            allowScope(rule.scope) &&
            rule.permits?.("recall", allowScope, owner) !== false,
        ),
      allowPath,
      searchParentDenied,
      searchIdentity(relative: string, syntaxMemo?: SearchPathSyntaxMemo): SearchAccess | false {
        // 摘要只在这次授权期间采集。祖先规则和递归链接的读证据不能替目标文件背书。
        const check: SearchCheck = { relative, syntaxMemo, dynamic: false };
        if (!allowPath(relative, "recall", false, check)) return false;
        const access = check.access;
        if (check.observation?.mismatch || !access) throw denied();
        if (check.dynamic) {
          const before = access;
          let same = false;
          aliases(relative, undefined, undefined, (after) => {
            same =
              after.realRelative === before.realRelative && searchFileKey(after.stat) === searchFileKey(before.stat);
          });
          if (!same) throw denied();
          access.dynamic = true;
          const digest = check.observation?.digest;
          if (digest !== undefined) access.sha256 = digest;
        }
        return access;
      },
      allowId,
      allowDocument: (id: string, revision: string, purpose: Purpose = "recall") =>
        state.paths.some((rule) => rule.id === id && rule.revision === revision && allowPath(rule.path, purpose)),
      canBackUp: state.available && owner,
      assert: (binding: KnowledgeBinding | undefined, savedVersion?: string) => {
        if (!binding || !active) return;
        if (
          (binding.stamp && binding.stamp !== stamp && binding.stamp !== policyStamp) ||
          (binding.whole &&
            (!state.available ||
              (!(owner && binding.governedSync) &&
                (roots.length > 0 || rules.length > 0 || sourceDirectories.length > 0)))) ||
          binding.paths.some((rel) => {
            const exactOwnerAction =
              owner &&
              (binding.noteEdit || binding.managedDelete || binding.managedHistory) &&
              aliases(rel).some((key) =>
                rules.some(
                  (entry) =>
                    entry.key === key &&
                    ((binding.noteEdit && state.paths[entry.order]!.ownerEditable) ||
                      ((binding.managedDelete || binding.managedHistory) &&
                        state.paths[entry.order]!.state === "admitted")),
                ),
              );
            if (allowPath(rel, binding.purpose, binding.subtree && !exactOwnerAction)) return false;
            if (
              !state.available ||
              !exactOwnerAction ||
              !binding.noteEdit ||
              !savedVersion ||
              binding.paths.length !== 1
            )
              return true;
            const exact = state.paths.filter((rule) => rule.path === rel);
            const rule = exact.length === 1 ? exact[0] : undefined;
            return rule?.state !== "admitted" || !rule.ownerEditable || !rule.confirmsDraft?.(savedVersion);
          }) ||
          binding.ids.some((id) => !allowId(id, binding.purpose))
        )
          throw denied();
      },
      filterSearch:
        !!state.allowUnregistered ||
        roots.length > 0 ||
        rules.length > 0 ||
        sourceDirectories.length > 0 ||
        !state.available,
      deniesBulk: !state.available || roots.length > 0 || rules.length > 0 || sourceDirectories.length > 0,
    };
  }

  /** Validate current bindings on first response and on every replay. */
  project(
    actor: KnowledgeActor,
    capability: string,
    binding: KnowledgeBinding | undefined,
    value: unknown,
    executing = false,
  ): unknown {
    if (!knowledgeSurface(capability)) return value;
    const guard = this.guard(actor, executing);
    if (!guard.active) return value;
    guard.assert(binding, capability === "notes.save" ? noteSaveVersion(value) : undefined);
    if (capability === "vault.exportPackage" || capability === "vault.importPackage") return value;
    const owner = actor.caller === "desktop" && actor.subject === "desktop";
    if (owner && /^(?:knowledge\.sources\.(?:configure|list)|knowledge\.jobs\.(?:read|list))$/.test(capability))
      return value;
    if (capability === "knowledge.sources.ingest") {
      const ref = KnowledgeRef.safeParse(object(value)?.ref).data;
      if (ref) {
        const { id } = decodeKnowledgeRef(ref);
        if (!guard.allowId(id, "evidence") && !guard.allowId(id, "extract")) throw denied();
      }
      return value;
    }
    const visible = (item: unknown) => {
      const data = object(item);
      if (!data) return typeof item !== "string" || guard.allowPath(item);
      const evidence =
        capability === "knowledge.read" &&
        data.contentKind === "evidence" &&
        Array.isArray(data.sourceRefs) &&
        data.sourceRefs.length === 1 &&
        KnowledgeRef.safeParse(data.sourceRefs[0]).data;
      const origin = evidence ? decodeKnowledgeRef(evidence) : undefined;
      const evidenceVisible =
        origin?.kind === "source" &&
        typeof data.id === "string" &&
        data.id.startsWith("evd-") &&
        guard.allowId(origin.id, "evidence");
      const purpose = binding?.purpose ?? "recall";
      return (
        PATH_KEYS.every((key) => {
          const value = data[key];
          if (typeof value !== "string" || !value) return true;
          // Browser package receipts name a server archive or a newly restored Vault, never a document in this Vault.
          if (
            (capability === "vault.browserPackage.save" && key === "path") ||
            (capability === "vault.browserPackage.restore" && key === "targetDir")
          )
            return true;
          if (capability === "wiki.diff" && (key === "from" || key === "to")) {
            const ref = KnowledgeRef.safeParse(value).data;
            return !!ref && guard.allowId(decodeKnowledgeRef(ref).id, purpose);
          }
          return guard.allowPath(value, purpose);
        }) &&
        ID_KEYS.every(
          (key) =>
            typeof data[key] !== "string" ||
            !VISIBLE_IDS.test(data[key]) ||
            (key === "id" && evidenceVisible) ||
            guard.allowId(data[key], purpose) ||
            (capability === "knowledge.sources.list" && guard.allowId(data[key], "evidence")),
        )
      );
    };
    if (Array.isArray(value)) return value.filter(visible);
    const data = object(value);
    if (!data) return value;
    if (capability.startsWith("memory.") && KnowledgeRef.safeParse(data.ref).success) {
      const ref = decodeKnowledgeRef(data.ref as string);
      if (capability === "memory.forget" ? !guard.allowForget(ref.id, ref.revision) : !guard.allowReceiptId(ref.id))
        throw denied();
    }
    if (!visible(data)) throw denied();
    if (capability === "knowledge.context.get" && Array.isArray(data.items)) {
      for (const item of data.items) {
        const ref = KnowledgeRef.safeParse(object(item)?.ref).data;
        if (!ref) throw denied();
        const { id, revision } = decodeKnowledgeRef(ref);
        if (!guard.allowDocument(id, revision, binding?.purpose)) throw denied();
      }
    }
    const projected = { ...data };
    for (const key of [
      "sources",
      "sessions",
      "entries",
      "hits",
      "pages",
      "backlinks",
      "paths",
      "files",
      "targets",
      "hiddenPaths",
      "recentNotes",
    ]) {
      const rows = projected[key];
      if (!Array.isArray(rows)) continue;
      const permitted = rows.filter(visible);
      // A filtered ranked page would still disclose the old counts, order and cursor.
      if (
        key === "hits" &&
        permitted.length !== rows.length &&
        (capability === "knowledge.search" || capability === "vault.search")
      )
        throw denied();
      projected[key] = permitted;
    }
    return projected;
  }

  allowsEvent(actor: KnowledgeActor, type: string, payload: unknown): boolean {
    if (!/^(?:vault\.|entity\.changed$)/.test(type)) return true;
    const state = this.state();
    // An exact owner is inactive precisely when the freshly loaded state is
    // inactive. Its eventual decision is already true in this case: there is
    // no grant lookup, path check or binding stamp to perform. Never cache this
    // decision; a new publication, pending write or unavailable state takes the
    // normal guard path on the next event, also for an idle replay journal.
    if (
      actor.caller === "desktop" &&
      actor.subject === "desktop" &&
      actor.session === undefined &&
      state.active === false &&
      state.available === true &&
      state.revision === undefined &&
      state.policyEpoch === undefined &&
      state.deletionEpoch === undefined &&
      state.sourceDirectories === undefined &&
      state.scopedSources === undefined &&
      Array.isArray(state.roots) &&
      state.roots.length === 0 &&
      Array.isArray(state.paths) &&
      state.paths.length === 0 &&
      Array.isArray(state.grants) &&
      state.grants.length === 0
    )
      return true;
    const guard = this.guardState(actor, state);
    if (!guard.active) return true;
    const data = object(payload) ?? {};
    return (
      PATH_KEYS.every((key) => typeof data[key] !== "string" || !data[key] || guard.allowPath(data[key])) &&
      ID_KEYS.every((key) => typeof data[key] !== "string" || !VISIBLE_IDS.test(data[key]) || guard.allowId(data[key]))
    );
  }
}
