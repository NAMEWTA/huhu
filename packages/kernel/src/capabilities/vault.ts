import { randomUUID } from "node:crypto";
import { lstatSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import {
  archiveSegments,
  errors,
  isWorkbenchCaller,
  KINDS,
  VaultIndexEntrySchema,
  VaultIndexSnapshotSchema,
  VaultListInput,
  VaultListOutput,
  WorkbenchAgentsText,
  WorkbenchAgentsPreview,
  HuhuError,
  VaultReadRangeInput,
  VaultReadRangeOutput,
} from "@huhu/contracts";
import {
  isVaultLocalPath,
  isModuleDocument,
  listDir,
  machineId,
  normalizeRelPath,
  OperationLog,
  protectedKindOf,
  readAsset,
  readWorkbenchAgentsText,
  readWorkbenchAgentsRaster,
  workbenchAgentsEntry,
  workbenchAgentsRasterMime,
  workbenchAgentsOrigin,
  resolveReadableAsset,
  VaultIndex,
  type Vault,
} from "@huhu/vault";
import { z } from "zod";
import { createSearchPathSyntaxMemo } from "../search-path-syntax.js";
import type { CapabilityRegistry, CapabilityContext } from "./define.js";
import { readSkillBundle } from "@huhu/vault/bundled-skills";
import { durableExternal, registerKernelCapability } from "./system.js";
import { AgentsOwnedFiles } from "./agents-owned-files.js";

const MAX_READ_BYTES = 10 * 1024 * 1024;

const DOMAIN_BY_DIR: Record<string, string> = Object.fromEntries(
  Object.values(KINDS).map((k) => [
    k.dir,
    k.plugin === "tasks"
      ? "tasks"
      : k.plugin === "notes"
        ? "comments"
        : k.dir === "Automations"
          ? "automations"
          : "runs",
  ]),
);
/** .huhu 下不作为“受管数据”列出的目录：运行态、历史仓库、缓存、草稿/回收站/操作日志（可靠性材料）、保险箱密文、界面状态。 */
const HIDDEN_STATE_DIRS = new Set([
  "runtime",
  "history",
  "cache",
  "drafts",
  "operations",
  "safe",
  "ui",
  "diagnostics",
  "tmp",
]);
const MANAGED_EXT = new Set([".md", ".json"]);
const MAX_MANAGED = 20_000;
const VAULT_INFO_PATH = ".huhu/vault.json";
const publicOperationKinds = new Set([
  ...Object.keys(KINDS).flatMap((kind) => [`rename-${kind}`, `delete-${kind}`]),
  "attach",
  "duplicate-folder",
  "duplicate-file",
  "rename-case",
  "move-folder",
  "move-file",
  "restore-ids",
  "archive-template-save",
]);

function assertReadableFile(vault: Vault, value: string, workbench: boolean): void {
  if (!workbench) return assertPublicFile(vault.root, value);
  const relative = normalizeRelPath(value);
  const absolute = vault.files.abs(relative);
  if (isVaultLocalPath(relative)) throw errors.permissionDenied(relative);
  if (!lstatSync(absolute, { throwIfNoEntry: false })) return;
  const actual = path.relative(realpathSync(vault.root), realpathSync(absolute)).split(path.sep).join("/");
  if (isVaultLocalPath(actual) || statSync(absolute).nlink > 1) throw errors.permissionDenied(relative);
}

function assertPublicFile(root: string, relative: string): void {
  const normalized = normalizeRelPath(relative);
  if (protectedKindOf(normalized)) throw errors.permissionDenied(normalized);
  resolveReadableAsset(root, normalized);
  let current = root;
  for (const part of normalized.split("/")) {
    current = path.join(current, part);
    const entry = lstatSync(current);
    if (entry.isSymbolicLink() || (entry.isFile() && entry.nlink !== 1))
      throw errors.permissionDenied("外部入口不能读取链接");
  }
  if (!lstatSync(current).isFile()) throw errors.notFound("普通文件");
}

function domainOf(rel: string): string {
  if (archiveSegments(rel)) return "archives";
  const top = Object.keys(DOMAIN_BY_DIR).find((root) => rel.startsWith(root + "/")) ?? rel.split("/")[0] ?? "";
  if (top === ".huhu") return "config";
  return DOMAIN_BY_DIR[top] ?? "notes";
}

function walkState(root: string, dir: string, out: { path: string; size: number; mtimeMs: number }[]): void {
  let names: import("node:fs").Dirent[];
  try {
    names = readdirSync(path.join(root, dir), { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of names) {
    if (out.length >= MAX_MANAGED) return;
    const rel = `${dir}/${e.name}`;
    if (isVaultLocalPath(rel) || isModuleDocument(rel) || rel === ".huhu/ssh/credentials" || rel === ".huhu/ssh/hosts")
      continue;
    if (e.isDirectory()) {
      if (dir === ".huhu" && HIDDEN_STATE_DIRS.has(e.name)) continue;
      if (e.name === "backups") continue;
      walkState(root, rel, out);
    } else if (e.isFile() && MANAGED_EXT.has(path.extname(e.name).toLowerCase())) {
      try {
        const st = statSync(path.join(root, rel));
        out.push({ path: rel, size: st.size, mtimeMs: st.mtimeMs });
      } catch {
        /* 文件刚被删除 */
      }
    }
  }
}

/** 注册内核 vault.* 能力（interfaces.md §2 kernel 行）。返回注销函数。 */
export function registerVaultCapabilities(registry: CapabilityRegistry, vault: Vault, index: VaultIndex): () => void {
  let bundledDirectories: readonly string[] | null | undefined;
  const installedDirectories = () => {
    if (bundledDirectories === undefined) {
      try {
        bundledDirectories = readSkillBundle().map(({ directory }) => directory);
      } catch {
        bundledDirectories = null;
      }
    }
    return bundledDirectories;
  };
  const assertFilesWorkbench = (c: CapabilityContext) => {
    c.signal.throwIfAborted();
    c.assertCapabilityCurrent?.();
    if (
      !isWorkbenchCaller(c.caller) ||
      c.delegatedBy ||
      !c.subject ||
      (c.caller === "desktop" && c.subject !== "desktop")
    )
      throw errors.permissionDenied("工作台文件用途");
  };
  const agentsOwned = new AgentsOwnedFiles(vault);
  const filesPathPermission = (c: CapabilityContext) => {
    const current = c.currentKnowledge?.();
    return (relative: string) => {
      const agents = relative.split("/")[0] === ".agents";
      // Knowledge scopes govern a narrower projection. A non-owner whose
      // scope gate is active has no new entitlement from a protected-tree purpose.
      if (agents && c.caller !== "desktop" && (c.knowledge?.active || current?.active)) return false;
      return (c.knowledge?.allowPath(relative) ?? true) && (!agents || (current?.allowPath(relative) ?? true));
    };
  };
  const assertAgentsOwner = (c: CapabilityContext, relative: string) => {
    assertFilesWorkbench(c);
    if (c.caller !== "desktop" || c.subject !== "desktop" || !filesPathPermission(c)(relative))
      throw errors.permissionDenied("本机技能文本编辑");
    vault.assertWritable();
  };
  let indexGeneration = randomUUID();
  let activeReindex: string | undefined;
  const infoVersion = () => vault.files.read(VAULT_INFO_PATH)?.version;
  const versionInput = z.object({ indexGeneration: z.string().optional() });
  function checkIndexGeneration(caller: string, expected: string | undefined): void {
    if (!isWorkbenchCaller(caller) && expected !== indexGeneration) throw errors.versionConflict(indexGeneration);
  }
  const offs = [
    registerKernelCapability(registry, {
      name: "vault.info",
      plugin: "kernel",
      scope: "read",
      input: z.object({ includeVersions: z.boolean().optional() }),
      output: z.object({
        id: z.string(),
        name: z.string(),
        readOnly: z.boolean(),
        formatVersion: z.number(),
        counts: z.record(z.string(), z.number()),
        indexing: z.boolean(),
        indexGeneration: z.string().optional(),
        version: z.string().optional(),
      }),
      exposable: true,
      defaultExposed: false,
      handler: (context, { includeVersions }) => ({
        id: vault.id,
        name: vault.currentInfo().name,
        readOnly: vault.readOnly,
        formatVersion: vault.info.formatVersion,
        counts: index.counts(context.knowledge?.allowPath),
        indexing: index.indexing,
        ...(includeVersions && { indexGeneration, version: infoVersion() }),
      }),
    }),
    registerKernelCapability(registry, {
      name: "vault.update",
      plugin: "kernel",
      scope: "write",
      ...durableExternal,
      exposable: true,
      defaultExposed: false,
      input: z.strictObject({
        name: z.string().optional(),
        description: z.string().optional(),
        vaultId: z.string().optional(),
        expectedVersion: z.string().optional(),
      }),
      output: z.union([
        z.object({ name: z.string(), description: z.string() }),
        z.object({ vaultId: z.string(), version: z.string() }),
      ]),
      handler: ({ caller }, i) => {
        const workbench = isWorkbenchCaller(caller);
        if (!workbench) {
          if (i.vaultId !== vault.id) throw errors.invalidInput("Vault 不匹配");
          if (i.name === undefined && i.description === undefined) throw errors.invalidInput("请指定名称或描述");
          const version = infoVersion();
          if (!version || i.expectedVersion !== version) throw errors.versionConflict(version ?? "missing");
        }
        const r = vault.updateInfo({
          ...(i.name !== undefined ? { name: i.name } : {}),
          ...(i.description !== undefined ? { description: i.description } : {}),
        });
        return workbench ? { name: r.name, description: r.description } : { vaultId: r.id, version: infoVersion()! };
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.location",
      plugin: "kernel",
      scope: "read",
      risk: "high",
      exposable: true,
      defaultExposed: false,
      input: z.object({}),
      output: z.object({
        root: z.string(),
        readOnly: z.boolean(),
        description: z.string(),
        engineDevice: z.string().optional(),
      }),
      handler: ({ caller }) => ({
        root: vault.root,
        readOnly: vault.readOnly,
        description: vault.currentInfo().description,
        ...(!isWorkbenchCaller(caller) && { engineDevice: machineId() }),
      }),
    }),
    registerKernelCapability(registry, {
      name: "vault.indexEntries",
      plugin: "kernel",
      scope: "read",
      input: z.object({ prefix: z.string().default("") }),
      output: z.array(VaultIndexEntrySchema),
      exposable: true,
      defaultExposed: false,
      handler: (c, i) => index.entries(i.prefix).filter((entry) => c.knowledge?.allowPath(entry.path) ?? true),
    }),
    registerKernelCapability(registry, {
      name: "vault.indexSnapshot",
      plugin: "kernel",
      scope: "read",
      input: z.object({}),
      output: VaultIndexSnapshotSchema,
      exposable: false,
      defaultExposed: false,
      handler: (c) => ({
        revision: c.knowledge && c.caller !== "desktop" ? 0 : index.treeRevision,
        entries: index.entries().filter((entry) => c.knowledge?.allowPath(entry.path) ?? true),
      }),
    }),
    registerKernelCapability(registry, {
      name: "vault.list",
      plugin: "kernel",
      scope: "read",
      input: VaultListInput,
      output: VaultListOutput,
      // 外部入口只拿目录元信息（名称 / 类型 / 大小 / 时间 / 受保护标记）；受保护目录不对外列出内容（见 handler）
      exposable: true,
      defaultExposed: false,
      handler: (c, i) => {
        if (!isWorkbenchCaller(c.caller) && i.includeProtected) throw errors.invalidInput("外部入口不能列出受保护目录");
        const workbenchFiles = i.purpose === "workbench-files";
        if (workbenchFiles) {
          assertFilesWorkbench(c);
          if (i.includeProtected) throw errors.invalidInput("工作台文件用途不支持通用受保护目录");
        }
        const allow = workbenchFiles ? filesPathPermission(c) : undefined;
        const result = listDir(vault.root, i.dir, {
          archive: isWorkbenchCaller(c.caller),
          cursor: i.cursor,
          limit: i.limit,
          includeProtected: i.includeProtected,
          ...(workbenchFiles
            ? { workbenchAgents: true as const, ...(allow && { allow }) }
            : c.knowledge && { allow: c.knowledge.allowPath }),
        });
        if (workbenchFiles) {
          assertFilesWorkbench(c);
          const currentAllow = filesPathPermission(c);
          const requested = i.dir
            ? i.dir
                .split("/")
                .filter((part) => part && part !== ".")
                .join("/")
            : "";
          if (
            (requested.split("/")[0] === ".agents" && !currentAllow(requested)) ||
            result.entries.some((entry) => entry.agentsAccess && !currentAllow(entry.path))
          )
            throw errors.permissionDenied("工作台技能目录");
        }
        return result;
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.readText",
      plugin: "kernel",
      scope: "read",
      input: z.strictObject({ path: z.string().min(1).max(1000) }),
      output: WorkbenchAgentsText,
      exposable: false,
      defaultExposed: false,
      handler: (c, i) => {
        assertFilesWorkbench(c);
        if (!filesPathPermission(c)(i.path)) throw errors.permissionDenied("工作台技能文件");
        const file = readWorkbenchAgentsText(vault.files, i.path);
        const origin = workbenchAgentsOrigin(file.path, installedDirectories());
        assertFilesWorkbench(c);
        if (!filesPathPermission(c)(i.path)) throw errors.permissionDenied("工作台技能文件");
        // A readable but unknown or installed file never becomes writable.
        // A Web reader is never the local creation owner.
        const created =
          c.caller === "desktop" && c.subject === "desktop" && origin === "unmanaged" && agentsOwned.isOwned(file.path);
        return { ...file, origin: created ? ("created-local" as const) : origin, readOnly: !created || vault.readOnly };
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.inspectPreview",
      plugin: "kernel",
      scope: "read",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({ path: z.string().min(1).max(1000) }),
      output: WorkbenchAgentsPreview,
      handler: (c, i) => {
        const authorize = () => {
          assertFilesWorkbench(c);
          if (!filesPathPermission(c)(i.path)) throw errors.permissionDenied("工作台技能文件");
        };
        const inspect = () => {
          authorize();
          const entry = workbenchAgentsEntry(vault.root, i.path);
          if (entry.kind !== "file" || entry.size === undefined || entry.mtimeMs === undefined)
            throw errors.invalidInput("只支持查看普通技能文件");
          authorize();
          return {
            path: entry.path,
            name: entry.name,
            size: entry.size,
            mtimeMs: entry.mtimeMs,
            access: entry.agentsAccess,
            origin: workbenchAgentsOrigin(entry.path, installedDirectories()),
          };
        };
        const initial = inspect();
        const { path, name, origin } = initial;
        if (initial.access === "text") return { kind: "text" as const, path, name, origin };
        const metadata = (reason: "unsupported" | "invalid-raster") => {
          const current = inspect();
          return {
            kind: "metadata" as const,
            path: current.path,
            name: current.name,
            origin: current.origin,
            size: current.size,
            mtimeMs: current.mtimeMs,
            reason,
          };
        };
        if (!workbenchAgentsRasterMime(i.path)) return metadata("unsupported");
        try {
          const image = readWorkbenchAgentsRaster(vault.files, i.path);
          authorize();
          return { kind: "image" as const, path, name, origin, ...image };
        } catch (error) {
          // Unsupported header/size is an honest metadata result. Never
          // convert cancellation, permission, disappearance or version loss.
          if (error instanceof HuhuError && error.code === "INVALID_INPUT") return metadata("invalid-raster");
          throw error;
        }
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.createText",
      plugin: "kernel",
      scope: "write",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({ path: z.string().min(1).max(1000) }),
      output: z.strictObject({ path: z.string(), version: z.string() }),
      handler: (c, i) => {
        const authorize = () => {
          assertAgentsOwner(c, i.path);
          if (workbenchAgentsOrigin(i.path, installedDirectories()) !== "unmanaged")
            throw errors.permissionDenied("当前技能来源不可写");
        };
        return agentsOwned.create(i.path, authorize);
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.createSkill",
      plugin: "kernel",
      scope: "write",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({ path: z.string().min(1).max(1000) }),
      output: z.strictObject({ path: z.string(), version: z.string() }),
      handler: (c, i) => {
        const authorize = () => {
          assertAgentsOwner(c, i.path);
          if (
            !filesPathPermission(c)(".agents/skills") ||
            workbenchAgentsOrigin(i.path, installedDirectories()) !== "unmanaged"
          )
            throw errors.permissionDenied("当前技能目录来源不可写");
        };
        return agentsOwned.createSkill(i.path, authorize);
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.saveText",
      plugin: "kernel",
      scope: "write",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({
        path: z.string().min(1).max(1000),
        text: z.string().max(4 * 1024 * 1024),
        expectedVersion: z.string().min(1),
        writeId: z.string().optional(),
      }),
      output: z.strictObject({ version: z.string() }),
      handler: (c, i) => {
        const authorize = () => {
          assertAgentsOwner(c, i.path);
          if (workbenchAgentsOrigin(i.path, installedDirectories()) !== "unmanaged")
            throw errors.permissionDenied("当前技能来源不可写");
        };
        return agentsOwned.save(i.path, i.text, i.expectedVersion, authorize);
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.draft.get",
      plugin: "kernel",
      scope: "read",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({ path: z.string().min(1).max(1000), withVersion: z.boolean().optional() }),
      output: z
        .strictObject({
          text: z.string(),
          baseVersion: z.string(),
          savedAt: z.iso.datetime(),
          outcome: z.literal("unknown").optional(),
          version: z.string(),
        })
        .nullable(),
      handler: (c, i) => agentsOwned.getDraft(i.path, () => assertAgentsOwner(c, i.path)),
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.draft.save",
      plugin: "kernel",
      scope: "write",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({
        path: z.string().min(1).max(1000),
        text: z.string().max(4 * 1024 * 1024),
        baseVersion: z.string(),
        expectedDraftVersion: z.string().nullable().optional(),
        outcome: z.literal("unknown").optional(),
        withVersion: z.boolean().optional(),
      }),
      output: z.strictObject({ ok: z.literal(true), version: z.string() }),
      handler: (c, i) => agentsOwned.saveDraft(i.path, i, () => assertAgentsOwner(c, i.path)),
    }),
    registerKernelCapability(registry, {
      name: "vault.agents.draft.discard",
      plugin: "kernel",
      scope: "write",
      exposable: false,
      defaultExposed: false,
      input: z.strictObject({ path: z.string().min(1).max(1000), expectedVersion: z.string().min(1) }),
      output: z.strictObject({ ok: z.literal(true) }),
      handler: (c, i) => agentsOwned.discardDraft(i.path, i.expectedVersion, () => assertAgentsOwner(c, i.path)),
    }),
    registerKernelCapability(registry, {
      name: "vault.readRange",
      plugin: "kernel",
      scope: "read",
      risk: "high",
      input: VaultReadRangeInput.extend({ expectedVersion: z.string().optional() }),
      output: VaultReadRangeOutput.extend({ version: z.string() }),
      exposable: true,
      defaultExposed: false,
      handler: ({ caller }, i) => {
        assertReadableFile(vault, i.path, isWorkbenchCaller(caller));
        const { bytes, size, version } = readAsset(vault.root, i.path, i.offset, i.length, i.expectedVersion);
        return {
          path: i.path,
          offset: i.offset,
          length: bytes.length,
          size,
          version,
          base64: bytes.toString("base64"),
          eof: i.offset + bytes.length >= size,
        };
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.managedFiles",
      plugin: "kernel",
      scope: "read",
      risk: "high",
      input: z.object({}),
      output: z.object({
        files: z.array(z.object({ path: z.string(), domain: z.string(), size: z.number(), mtimeMs: z.number() })),
        truncated: z.boolean(),
      }),
      exposable: true,
      defaultExposed: false,
      handler: ({ caller, knowledge }) => {
        const files: { path: string; domain: string; size: number; mtimeMs: number }[] = [];
        const workbench = isWorkbenchCaller(caller);
        for (const e of index.entries()) {
          if (
            e.type !== "file" ||
            !MANAGED_EXT.has(path.extname(e.path).toLowerCase()) ||
            (!workbench && protectedKindOf(e.path))
          )
            continue;
          if (knowledge && !knowledge.allowPath(e.path)) continue;
          files.push({ path: e.path, domain: domainOf(e.path), size: e.size, mtimeMs: e.mtimeMs });
        }
        if (workbench) {
          const state: { path: string; size: number; mtimeMs: number }[] = [];
          walkState(vault.root, ".huhu", state);
          for (const f of state)
            if (!knowledge || knowledge.allowPath(f.path)) files.push({ ...f, domain: domainOf(f.path) });
        }
        files.sort((a, b) => a.path.localeCompare(b.path));
        return { files: files.slice(0, MAX_MANAGED), truncated: files.length > MAX_MANAGED };
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.pendingOperations",
      plugin: "kernel",
      scope: "read",
      risk: "high",
      input: z.object({ opIds: z.array(z.string()).max(1000).optional() }),
      output: z.array(
        z.object({
          opId: z.string(),
          kind: z.string(),
          state: z.string(),
          createdAt: z.string(),
          attention: z.array(z.string()),
        }),
      ),
      exposable: true,
      defaultExposed: false,
      // 未完成操作：写到一半的多文件操作（prepared）与需要人工处理的（needs_attention）；用于数据页与“关闭前备份”
      handler: ({ caller, knowledge }, { opIds }) =>
        new OperationLog(vault.files, path.join(vault.stateDir, "operations"))
          .list()
          .filter((o) => o.state === "prepared" || o.state === "needs_attention")
          .filter(
            (o) =>
              !knowledge ||
              o.steps.every(({ path, from }) => knowledge.allowPath(path) && (!from || knowledge.allowPath(from))),
          )
          .filter(
            (o) =>
              (!opIds || opIds.includes(o.opId)) && (isWorkbenchCaller(caller) || publicOperationKinds.has(o.kind)),
          )
          .map((o) => ({
            opId: o.opId,
            kind: o.kind,
            state: o.state,
            createdAt: o.createdAt,
            attention: isWorkbenchCaller(caller) ? (o.attention ?? []) : [],
          })),
    }),
    registerKernelCapability(registry, {
      name: "vault.search",
      plugin: "kernel",
      scope: "read",
      input: z.object({
        query: z.string().min(1),
        kind: z.string().optional(),
        limit: z.number().int().min(1).max(200).default(50),
      }),
      output: z.object({
        indexing: z.boolean(),
        hits: z.array(
          z.object({
            path: z.string(),
            kind: z.string(),
            id: z.string().optional(),
            title: z.string(),
            score: z.number(),
            archive: z.boolean(),
          }),
        ),
      }),
      exposable: true,
      defaultExposed: false,
      handler: (c, i) => {
        // 证明只随本次调用保留。排名取决于整组可见文件，包括非命中与被截断的行。
        const generation = index.searchGeneration;
        const guard = c.knowledge?.filterSearch ? c.knowledge : undefined;
        const syntaxMemo = guard ? createSearchPathSyntaxMemo() : undefined;
        const identities = new Map<string, string | false>();
        const deniedParents = new Set<string>();
        const check = (current: NonNullable<typeof guard>, path: string) => {
          const access = current.searchIdentity(path, syntaxMemo);
          if (index.searchGeneration !== generation) throw errors.notFound("资料不存在或不可访问");
          if (access === false) return false;
          const key = index.confirmedSearchFileKey(path, access);
          if (key === undefined) throw errors.notFound("资料不存在或不可访问");
          // 已核对真实相对路径等于当前 Map 键，因此这里只需比较本次文件键。
          return key;
        };
        const r = index.query(i.query, {
          limit: i.limit,
          ...(i.kind ? { kind: i.kind } : {}),
          ...(guard && {
            // Isolate the reusable scoring corpus by principal and policy
            // description. Neither digest substitutes for the live allow check.
            scopeKey: JSON.stringify([c.caller, guard.policyStamp]),
            policyStamp: guard.stamp,
            denyParent: (parent: string) => {
              if (!guard.searchParentDenied(parent)) return false;
              deniedParents.add(parent);
              return true;
            },
            allow: (path: string) => {
              const identity = check(guard, path);
              identities.set(path, identity);
              return identity !== false;
            },
          }),
        });
        c.bindSearchVisibility?.((current) => {
          if (index.searchGeneration !== generation || !!guard !== (current.active && current.filterSearch))
            return false;
          // A newly loaded guard must confirm every omitted group again. If
          // its current proof is unavailable, restore the exact old per-file
          // comparison for that group instead of accepting stale denial.
          const provenDenied = new Set<string>();
          for (const parent of deniedParents) if (current.searchParentDenied(parent)) provenDenied.add(parent);
          if (provenDenied.size !== deniedParents.size) {
            // Restoring only the missed groups first would reorder dynamic
            // callbacks. Revisit every unproven path in original global order.
            if (
              !index.recheckSearchPaths(
                provenDenied,
                (path) => check(current, path) === (identities.get(path) ?? false),
              )
            )
              return false;
          } else {
            for (const [path, identity] of identities) if (check(current, path) !== identity) return false;
          }
          return index.searchGeneration === generation;
        });
        return { ...r, hits: r.hits.map((h) => ({ ...h, archive: Boolean(archiveSegments(h.path)) })) }; // 档案是普通笔记，另加标记供命令面板分组
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.readBinary",
      plugin: "kernel",
      scope: "read",
      risk: "high",
      input: z.object({ path: z.string(), expectedVersion: z.string().optional() }),
      output: z.object({ path: z.string(), base64: z.string(), size: z.number(), version: z.string().optional() }),
      exposable: true,
      defaultExposed: false,
      handler: ({ caller }, i) => {
        const workbench = isWorkbenchCaller(caller);
        assertReadableFile(vault, i.path, workbench);
        const { bytes, size, version } = readAsset(
          vault.root,
          i.path,
          0,
          MAX_READ_BYTES,
          i.expectedVersion,
          MAX_READ_BYTES,
        );
        return { path: i.path, base64: bytes.toString("base64"), size, ...(!workbench && { version }) };
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.readFile",
      plugin: "kernel",
      scope: "read",
      input: z.object({ path: z.string() }),
      output: z.object({ path: z.string(), text: z.string(), version: z.string() }),
      exposable: true,
      defaultExposed: false,
      handler: ({ caller }, i) => {
        assertReadableFile(vault, i.path, isWorkbenchCaller(caller));
        const f = vault.files.read(i.path); // 路径守卫在 abs() 内
        if (!f) throw errors.notFound(`文件不存在：${i.path}`);
        if (f.bytes.length > MAX_READ_BYTES) throw errors.invalidInput("文件超过 10 MiB，不支持读取");
        return { path: i.path, text: f.bytes.toString("utf8"), version: f.version };
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.reindex",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      ...durableExternal,
      input: versionInput,
      output: z.object({ completed: z.boolean(), runId: z.string().optional() }),
      exposable: true,
      defaultExposed: false,
      timeoutMs: 10 * 60_000,
      handler: async ({ caller, signal }, input) => {
        checkIndexGeneration(caller, input.indexGeneration);
        if (index.indexing) throw errors.invalidInput("正在建立索引");
        signal.throwIfAborted();
        const runId = randomUUID();
        indexGeneration = runId;
        activeReindex = runId;
        const cancel = () => index.cancel();
        signal.addEventListener("abort", cancel, { once: true });
        try {
          const completed = await index.reindex();
          return { completed, ...(!isWorkbenchCaller(caller) && { runId }) };
        } finally {
          signal.removeEventListener("abort", cancel);
          activeReindex = undefined;
          indexGeneration = randomUUID();
        }
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.clearIndex",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      ...durableExternal,
      input: versionInput,
      output: z.object({ cleared: z.boolean() }),
      exposable: true,
      defaultExposed: false,
      handler: ({ caller }, input) => {
        checkIndexGeneration(caller, input.indexGeneration);
        vault.assertWritable();
        if (!index.clearSearch()) return { cleared: false };
        indexGeneration = randomUUID();
        return { cleared: true };
      },
    }),
    registerKernelCapability(registry, {
      name: "vault.reindexCancel",
      plugin: "kernel",
      scope: "admin",
      risk: "high",
      ...durableExternal,
      input: versionInput,
      output: z.object({ cancelled: z.boolean() }),
      exposable: true,
      defaultExposed: false,
      // 首次建立索引不可取消（没有旧索引可保留）
      handler: ({ caller }, input) => {
        checkIndexGeneration(caller, input.indexGeneration);
        const can = index.indexing && index.hasContentIndex && activeReindex !== undefined;
        if (can) index.cancel();
        return { cancelled: can };
      },
    }),
  ];
  return () => offs.forEach((off) => off());
}
