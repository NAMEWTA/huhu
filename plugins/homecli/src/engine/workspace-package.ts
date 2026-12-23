import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import { HerdrCore, type HerdrClient } from "@huhu/herdr-client";
import { machineId, type Vault, type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import {
  leaves,
  SpaceLayoutSchema,
  WORKSPACE_DOCUMENT,
  WorkspaceDocumentSchema,
  type Pane,
  type SpaceLayout,
} from "../shared/workspace-layout.js";
import { SpaceStore } from "./spaces.js";
import { readAcceptedTargetLayout, targetDocument, targetLayoutDocument } from "./target-workspaces.js";

export const workspacePackagePath = ".huhu/homecli/workspace-layout.snapshot.json";
export const workspaceSpaceDirectory = ".huhu/homecli/spaces";
const catalog = workspaceSpaceDirectory;
const maxDocumentBytes = 1024 * 1024;
const envelope = z.strictObject({ version: z.int().nonnegative(), value: z.unknown() });
const portable = z
  .strictObject({ format: z.literal(1), spaces: z.record(z.string().regex(/^space-[a-z0-9]+$/u), SpaceLayoutSchema) })
  .refine(({ spaces }) =>
    Object.values(spaces).every(({ tabs }) =>
      tabs.every(({ pane }) => leaves(pane).every(({ sessionId }) => sessionId === null)),
    ),
  );

export function agentCoreOptions(vaultId: string, stateDir: string, bin = process.env["HUHU_HOMECLI_HC_BIN"] ?? "hc") {
  const machine = machineId();
  const env = process.env;
  const sharedFixture = env["HUHU_HOMECLI_ISOLATED_CORE"] === "0" && Boolean(env["HC_SOCKET"]);
  const isolated = !sharedFixture && (env["VITEST"] === "true" || env["TEST_WORKER_INDEX"] !== undefined);
  return {
    bin,
    vaultId,
    machineId: machine,
    hostGlobal: true,
    isolated,
    runtimeDir: path.join(stateDir, "runtime", machine, "herdr"),
  };
}

export function workspaceDocumentName(core: HerdrCore, vaultId: string) {
  return core.ownership === "shared"
    ? `huhu-w-${createHash("sha256").update(vaultId).digest("hex").slice(0, 25)}`
    : WORKSPACE_DOCUMENT;
}

function parseDocument(input: unknown) {
  const reply = envelope.safeParse(input);
  if (!reply.success) throw new HuhuError("INTERNAL", "无法核对 Core 保存的工作区布局");
  const { version, value } = reply.data;
  const parsed = WorkspaceDocumentSchema.safeParse(value ?? { format: 1, spaces: {} });
  if (!parsed.success) throw errors.invalidInput("工作区布局格式无效，已保留原文档");
  return { version, value: parsed.data };
}

export async function readWorkspaceDocument(client: HerdrClient, name: string, signal?: AbortSignal) {
  return parseDocument(await client.call("doc.get", { name }, signal));
}

export function readWorkspacePackage(files: VaultFiles) {
  const entry = files.read(workspacePackagePath);
  if (!entry) return undefined;
  try {
    if (entry.bytes.length <= maxDocumentBytes) return portable.parse(JSON.parse(entry.bytes.toString("utf8"))).spaces;
  } catch {
    // Report only the package entry, not its potentially malformed contents.
  }
  throw errors.invalidInput("工作区布局快照无效或超过 1 MiB");
}

export function openWorkspaceSpaces(files: VaultFiles, forceReadOnly = false) {
  return new SpaceStore(files.abs(catalog), machineId(), undefined, {
    vaultRoot: files.root,
    readOnly: files.readOnly || forceReadOnly,
  });
}

export function workspacePackageCatalog(files: VaultFiles) {
  return new Map(
    [...openWorkspaceSpaces(files, true).packageFiles()].map(([name, data]) => [`${catalog}/${name}`, data]),
  );
}

export function validateWorkspacePackage(files: VaultFiles, restored: ReadonlyMap<string, string>) {
  const catalogue = workspacePackageCatalog(files);
  for (const name of restored.keys()) {
    const normalized = name.toLowerCase();
    if (normalized.startsWith(`${catalog}/`) && !catalogue.has(name))
      throw errors.invalidInput("数据包中的 Space 记录无效");
    if (normalized === workspacePackagePath && name !== workspacePackagePath)
      throw errors.invalidInput("工作区布局快照路径无效");
  }
  if (!restored.has(workspacePackagePath)) return;
  const snapshot = readWorkspacePackage(files);
  const spaces = new Set(
    openWorkspaceSpaces(files, true)
      .list(true)
      .map(({ id }) => id),
  );
  if (!snapshot || Object.keys(snapshot).some((id) => !spaces.has(id) || !restored.has(`${catalog}/${id}.json`)))
    throw errors.invalidInput("工作区布局快照引用了数据包中不存在的 Space");
}

function projectLayout({ tabs }: SpaceLayout): SpaceLayout {
  let nextId = 0;
  function projectPane(node: Pane): Pane {
    const id = `restored-pane-${++nextId}`;
    if (node.kind === "leaf")
      return { kind: "leaf", id, sessionId: null, ...((node.sessionId || node.unbound) && { unbound: true as const }) };
    return {
      kind: "split",
      id,
      axis: node.axis,
      ratio: node.ratio,
      first: projectPane(node.first),
      second: projectPane(node.second),
    };
  }
  return { tabs: tabs.map(({ pane }, index) => ({ id: `restored-tab-${index + 1}`, pane: projectPane(pane) })) };
}

const unavailable = () =>
  new HuhuError("HERDR_UNAVAILABLE", "无法核对已保存的工作区布局，请重新导出", { retryable: true });

function readColdWorkspace(
  files: VaultFiles,
  options: ReturnType<typeof agentCoreOptions>,
  core: HerdrCore,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (core.ownership === "shared") {
    try {
      return z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(core.documentsPath, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT" || existsSync(core.documentsPath + ".bad"))
        throw unavailable();
      return undefined;
    }
  }
  const documentPath = `.huhu/runtime/${options.machineId}/herdr/state/herdr-core/huhu/docs.json`;
  const persisted = files.read(documentPath);
  if (!persisted) {
    if (files.exists(`${documentPath}.bad`)) throw unavailable();
    return undefined;
  }
  return z.record(z.string(), z.unknown()).parse(JSON.parse(persisted.bytes.toString("utf8")));
}

export async function workspacePackageSnapshot(
  vault: Pick<Vault, "id" | "files">,
  signal: AbortSignal,
  existing?: HerdrCore,
) {
  const options = agentCoreOptions(vault.id, path.join(vault.files.root, ".huhu"));
  const core = existing ?? new HerdrCore(options);
  try {
    const client = await core.peek(signal);
    if (client === null) throw unavailable();
    const name = workspaceDocumentName(core, vault.id);
    const cold = client === "absent" ? readColdWorkspace(vault.files, options, core, signal) : undefined;
    const localDoc = cold?.[name];
    const accepted =
      client === "absent"
        ? localDoc
          ? parseDocument(localDoc)
          : undefined
        : await readWorkspaceDocument(client, name, signal);
    signal.throwIfAborted();
    const store = openWorkspaceSpaces(vault.files, true);
    const layouts = { ...readWorkspacePackage(vault.files), ...accepted?.value.spaces };
    const bound = store.listRemote().filter(({ binding }) => binding?.status === "bound");
    const hello =
      bound.length && client !== "absent"
        ? await client.call<{ core: { id: string } }>("hello", { generation: 1 }, signal)
        : undefined;
    for (const space of bound) {
      const remote = store.remote(space.id, space.revision);
      const document = targetDocument(vault.id, remote.machineId, remote.coreId, space.id);
      const cached = readAcceptedTargetLayout(vault.files, options.machineId, document);
      const known = cached?.document === document ? cached : undefined;
      const persisted = cold?.[document];
      const current =
        client !== "absent" && hello?.core?.id === remote.coreId
          ? targetLayoutDocument.parse(await client.call("doc.get", { name: document }, signal))
          : persisted === undefined
            ? undefined
            : targetLayoutDocument.parse(persisted);
      if (current && current.version >= (known?.revision ?? 0) && current.value) layouts[space.id] = current.value;
      else if (known) layouts[space.id] = known.layout;
    }
    const packaged = workspacePackageCatalog(vault.files);
    const spaces = Object.fromEntries(
      store
        .list(true)
        .flatMap(({ id }) =>
          layouts[id] && packaged.has(`${catalog}/${id}.json`) ? [[id, projectLayout(layouts[id])]] : [],
        ),
    );
    const spaceIds = Object.keys(spaces);
    if (!spaceIds.length) return undefined;
    const bytes = Buffer.from(JSON.stringify(portable.parse({ format: 1, spaces })) + "\n");
    if (bytes.length > maxDocumentBytes) throw errors.invalidInput("工作区布局快照超过 1 MiB");
    const spaceFiles = new Map<string, string>();
    for (const id of spaceIds) {
      const relative = `${catalog}/${id}.json`;
      const source = packaged.get(relative);
      if (!source) throw new HuhuError("VERSION_CONFLICT", "备份期间工作区已变化，请重新导出", { retryable: true });
      spaceFiles.set(relative, createHash("sha256").update(source).digest("hex"));
    }
    return { bytes, spaceFiles };
  } catch (error) {
    if (error instanceof HuhuError && error.details?.["outcome"] === "unknown") throw error;
    signal.throwIfAborted();
    if (error instanceof HuhuError && error.retryable) throw error;
    throw unavailable();
  } finally {
    if (!existing) core.dispose();
  }
}
