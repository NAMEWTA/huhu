import { createHash } from "node:crypto";
import {
  archiveSegments,
  decodeKnowledgeRef,
  KNOWLEDGE_BASE,
  KNOWLEDGE_ROOTS,
  isKnowledgeWikiPath,
  errors,
  KnowledgeRef,
  type KnowledgeScope,
} from "@huhu/contracts";
import { normalizeRelPath, sameFileSnapshot, type SearchAccess } from "@huhu/vault";
import { describeSearchPath, knowledgePathKey as KEY, type SearchPathSyntaxMemo } from "./search-path-syntax.js";
import { createKnowledgePathAliases } from "./knowledge-path-aliases.js";
import {
  type Purpose,
  type KnowledgeActor,
  type KnowledgeBinding,
  type ProjectedFile,
  type RecentNotesQuery,
  recentVisibleNotes,
  projectedFile,
  PATH_KEYS,
  ID_KEYS,
  VISIBLE_IDS,
  object,
  noteSaveVersion,
  knowledgeSurface,
} from "./knowledge-binding.js";
export { type KnowledgeActor, type KnowledgeBinding, noteSaveVersion, knowledgeSurface };
export { KnowledgeBindingSchema, bindKnowledgeResources } from "./knowledge-binding.js";
import {
  type SearchCheck,
  bytesObserver,
  type KnowledgePathRule,
  type KnowledgeAccessState,
  isPublishedSearchPolicy,
  matchingScope,
  plainSearchPolicy,
  describePaths,
} from "./knowledge-search-policy.js";
export type { KnowledgePathRule, KnowledgeAccessState };
export { publishKnowledgeSearchRules } from "./knowledge-search-policy.js";

const DEFAULT_ROOTS = Object.values(KNOWLEDGE_ROOTS);
const AT_OR_UNDER = (entry: string, base: string) => entry === base || entry.startsWith(base + "/");
const denied = () => errors.notFound("资料不存在或不可访问");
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
          // A scope restriction can change without touching the rules. A later
          // page may still contain only visible rows but carry an obsolete total.
          !owner && active,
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
    // Guard-local structural proofs only. Published rules can still contain dynamic byte callbacks.
    let staticInputs: boolean | undefined;
    let plainRules: boolean | undefined;
    const staticSearchPolicy = (allowPublishedRules: boolean) => {
      if (!active || owner) return false;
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
        // A denied ancestor wins over a narrower grant before any physical or dynamic check.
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
    const aliases = createKnowledgePathAliases(this.root, active);
    const checking = new Set<string>();
    const allowPath = (
      relative: string,
      purpose: Purpose = "recall",
      subtree = false,
      check?: SearchCheck,
      projection?: ProjectedFile,
    ): boolean => {
      if (!active) return true;
      try {
        const syntax = check?.syntaxMemo ? describeSearchPath(relative, check.syntaxMemo) : undefined;
        const normalized = syntax?.normalized ?? normalizeRelPath(relative);
        const initial = syntax?.initial ?? KEY(normalized);
        const logical = matching(initial, subtree, syntax?.parent);
        // Both logical and physical names must be permitted, even for links.
        if (!owner && logical.some((entry) => deniesLogical(entry, purpose))) return false;
        const candidates = aliases(
          relative,
          normalized,
          initial,
          check &&
            ((value) => {
              check.normalized = normalized;
              check.initial = initial;
              check.access = value;
            }),
          projection,
        );
        if (!candidates.length) return false;
        const allowed = candidates.every((candidate) => {
          // Restricted readers cannot acquire the workbench's root skill
          // projection through a generic read, a directory alias or a replay.
          if (!owner && AT_OR_UNDER(candidate, ".agents")) return false;
          if (
            AT_OR_UNDER(candidate, KNOWLEDGE_BASE) &&
            (!isKnowledgeWikiPath(candidate) || !roots.some((root) => AT_OR_UNDER(candidate, root)))
          )
            return false;
          if (!state.available) return false;
          const matches = candidate === initial ? logical : matching(candidate, subtree);
          if (matches.length)
            return !subtree && matches.every(({ order }) => visibleRule(state.paths[order]!, purpose, check));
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
          if (subtree && (managed || governed)) return false;
          if (
            managed &&
            !rules.some(
              ({ key, order }) => AT_OR_UNDER(key, candidate) && visibleRule(state.paths[order]!, purpose, check),
            )
          )
            return false;
          if (
            governed &&
            !rules.some(
              ({ key, order }) => AT_OR_UNDER(key, candidate) && visibleRule(state.paths[order]!, purpose, check),
            )
          )
            return false;
          return true;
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
    const wholeAllowed = (ownerOperation: boolean) =>
      state.available && ((owner && ownerOperation) || (!roots.length && !rules.length && !sourceDirectories.length));
    return {
      active,
      canManageIndex: !active || wholeAllowed(true),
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
      canSliceSearch: () => staticSearchPolicy(false),
      searchIdentity(relative: string, syntaxMemo?: SearchPathSyntaxMemo): SearchAccess | false {
        // 摘要只在这次授权期间采集。祖先规则和递归链接的读证据不能替目标文件背书。
        const check: SearchCheck = { relative, syntaxMemo, dynamic: false };
        if (!allowPath(relative, "recall", false, check)) return false;
        const access = check.access;
        if (check.observation?.mismatch || !access) throw denied();
        if (check.dynamic) {
          const before = access;
          let same = false;
          // Reuse only the logical spelling. Resolve both names and lstat again after the callback.
          aliases(relative, check.normalized, check.initial, (after) => {
            same = after.realRelative === before.realRelative && sameFileSnapshot(after.stat, before.stat);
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
          (binding.whole && !wholeAllowed(!!(binding.governedSync || binding.indexManagement))) ||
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
    recentNotes?: RecentNotesQuery,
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
    const visible = (item: unknown, collection?: string) => {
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
          const projection = key === "path" ? projectedFile(capability, collection, data) : undefined;
          return guard.allowPath(value, purpose, false, undefined, projection);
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
    if (Array.isArray(value)) {
      const allowed = (item: unknown) => visible(item, "items");
      return !executing && capability === "notes.list" && recentNotes
        ? recentVisibleNotes(value, allowed, recentNotes)
        : value.filter(allowed);
    }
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
      const permitted = rows.filter((item) => visible(item, key));
      // Filtering an already paginated result still discloses the old counts
      // and cursor. A directory cursor can even contain the revoked name.
      if (
        permitted.length !== rows.length &&
        ((key === "hits" && (capability === "knowledge.search" || capability === "vault.search")) ||
          (key === "entries" && capability === "vault.list"))
      )
        throw denied();
      projected[key] = permitted;
    }
    return projected;
  }

  allowsEvent(actor: KnowledgeActor, type: string, payload: unknown): boolean {
    if (!/^(?:vault\.|entity\.changed$)/.test(type)) return true;
    const state = this.state();
    // An inactive exact owner needs no grant, path or stamp. Re-evaluate on every event, including replay.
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
