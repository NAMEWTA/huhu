import { createHash } from "node:crypto";
import path from "node:path";
import { errors } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import {
  MCP_PORTABLE_SYNC_PATH,
  SyncScopePreviewSchema,
  type SyncScopeDestination,
  type SyncScopePreview,
  type SyncScopeSelection,
} from "../shared/sync-scope.js";
import { httpTarget, isPlainSyncRemote, toolRemote } from "./remote-auth.js";
import type { GitRunner } from "./git.js";
import { ledgerKind, portableDeclaration } from "./sync-scope-paths.js";

// The owning plugins supply only validated path membership or the strict
// portable declaration. Raw MCP configuration/ledger contents never cross
// this preview boundary.
export interface SyncScopeSources {
  ledger(
    includeAttachments: boolean,
    signal: AbortSignal,
  ): Promise<{
    revision: string;
    paths: readonly string[];
    attachmentPaths: readonly string[];
    projectedPaths: readonly string[];
  } | null>;
  captureLedger?(
    includeAttachments: boolean,
    expectedRevision: string,
    paths: readonly string[],
    signal: AbortSignal,
  ): Promise<ReadonlyMap<string, Uint8Array> | null>;
  ledgerBackup?(
    files: ReadonlyMap<string, Uint8Array>,
    bookId: string,
    includeAttachments: boolean,
    signal: AbortSignal,
  ): Promise<{ fileName: string; base64: string } | null>;
  settleLedgerRestore?(
    context: CapabilityContext,
    previewId: string,
    decision: "confirmed" | "abandon",
  ): Promise<"confirmed" | "cancelled" | null>;
  mcp(signal: AbortSignal): Promise<{ document: unknown; rejectedCount: number } | null>;
}
function sensitive(file: string) {
  const lower = file.toLowerCase();
  if (lower === ".huhu/ledger" || lower.startsWith(".huhu/ledger/")) return "ledger";
  if (
    lower === ".huhu/mcp" ||
    lower.startsWith(".huhu/mcp/") ||
    lower === ".huhu/mcp-portable" ||
    lower.startsWith(".huhu/mcp-portable/")
  )
    return "mcp";
  return null;
}

function safeTarget(remote: string): string | null {
  if (
    !remote ||
    remote.trim() !== remote ||
    remote.startsWith("-") ||
    /[\0\r\n]/u.test(remote) ||
    !isPlainSyncRemote(remote)
  )
    return null;
  if (path.isAbsolute(remote)) return remote;
  try {
    return httpTarget(remote) ?? toolRemote(remote);
  } catch {
    return null;
  }
}

/** Local Git metadata only: no fetch, credential retrieval, ref/config changes
 * or transport. Never echo an unrecognized/mismatched actual remote URL. */
export async function readScopeDestination(
  git: GitRunner,
  configuredRemote: string,
  branch: string,
  signal: AbortSignal,
): Promise<SyncScopeDestination> {
  const remote = safeTarget(configuredRemote);
  if (!remote) throw errors.invalidInput("尚未配置可核验的同步远端");
  signal.throwIfAborted();
  const result = await git.run(["remote", "get-url", "--all", "--push", "origin"], { signal, okCodes: [1, 2, 128] });
  if (result.code !== 0) return { remote, branch, status: "not-bound" };
  const found = result.stdout.split(/\r?\n/u);
  if (found.at(-1) === "") found.pop();
  const status = found.length === 1 && safeTarget(found[0]!) === remote ? "matched" : "mismatch";
  return { remote, branch, status };
}

function unique(values: readonly string[]) {
  const found = new Set(values);
  if (values.length !== found.size || found.size > 20000) throw errors.invalidInput("同步范围尚无法完整核对");
  return found;
}

export async function buildScopePreview(
  selection: SyncScopeSelection,
  revision: string,
  head: string | null,
  destination: SyncScopeDestination,
  defaultPlan: { push: string[]; skipped: { path: string; reason: string }[] },
  exclude: (file: string) => string | undefined,
  sources: SyncScopeSources | undefined,
  signal: AbortSignal,
): Promise<SyncScopePreview> {
  const planned: SyncScopePreview["planned"] = [];
  const skipped = new Map<string, string>();
  const notices: string[] = [];
  const sourceRevisions: SyncScopePreview["sourceRevisions"] = { ledger: null, mcp: null };
  for (const file of unique(defaultPlan.push)) {
    if (sensitive(file)) throw errors.invalidInput("无法核对现有默认同步范围");
    planned.push({ path: file, category: "default", source: "default", detail: "原默认同步范围" });
  }
  for (const { path: file, reason } of defaultPlan.skipped) {
    const kind = sensitive(file);
    if (kind === "mcp") {
      skipped.set(".huhu/mcp/", "原 MCP 配置、本机授权及运行资料永远不纳入");
    } else if (kind === "ledger") {
      const part = ledgerKind(file);
      if (part) skipped.set(file, part === "ledger-records" ? "账本正文未勾选或尚未核验" : "账本附件未勾选或尚未核验");
      else skipped.set(".huhu/ledger/", "账本事务、缓存或非账本索引快照文件不纳入");
    } else skipped.set(file, reason);
  }
  // Before an explicit checkbox no ledger or MCP owner data is read.
  if (!selection.includeLedgerRecords) skipped.set(".huhu/ledger/books.json", "账本正文未勾选");
  if (!selection.includeLedgerAttachments) skipped.set(".huhu/ledger/books/*/attachments/", "账本附件未勾选");
  if (!selection.includeMcpPortable) skipped.set(MCP_PORTABLE_SYNC_PATH, "MCP 可移植声明未勾选");
  if (selection.includeLedgerRecords || selection.includeLedgerAttachments) {
    let ledger: Awaited<ReturnType<SyncScopeSources["ledger"]>> = null;
    try {
      ledger = (await sources?.ledger(selection.includeLedgerAttachments, signal)) ?? null;
    } catch {
      signal.throwIfAborted();
      notices.push("账本索引、关系或凭证完整性未核验，暂不纳入。");
    }
    signal.throwIfAborted();
    if (!ledger) {
      if (selection.includeLedgerRecords) skipped.set(".huhu/ledger/books.json", "账本快照暂不可核验");
      if (selection.includeLedgerAttachments) skipped.set(".huhu/ledger/books/*/attachments/", "账本凭证暂不可核验");
      notices.push("请在本机启用账本并确认其事务恢复状态，再重新预览。");
    } else {
      if (!/^[0-9a-f]{64}$/u.test(ledger.revision)) throw errors.invalidInput("账本快照版本未核验");
      sourceRevisions.ledger = ledger.revision;
      const ids = unique(ledger.paths),
        projected = unique(ledger.projectedPaths),
        attachments = unique(ledger.attachmentPaths);
      if (
        [...ids].some((file) => !ledgerKind(file)) ||
        [...projected].some(
          (file) =>
            !ids.has(file) ||
            (file !== ".huhu/ledger/books.json" && !/^\.huhu\/ledger\/books\/[^/]+\/state\.json$/u.test(file)),
        ) ||
        [...attachments].some((file) => ledgerKind(file) !== "ledger-attachments") ||
        [...ids].some(
          (file) =>
            ledgerKind(file) === "ledger-attachments" &&
            (!selection.includeLedgerAttachments || !attachments.has(file)),
        ) ||
        (selection.includeLedgerAttachments && [...attachments].some((file) => !ids.has(file))) ||
        (!selection.includeLedgerAttachments &&
          [...ids].some(
            (file) => ledgerKind(file) === "ledger-records" && file.endsWith("/state.json") && !projected.has(file),
          ))
      )
        throw errors.invalidInput("账本快照白名单或投影不完整，请重新预览");
      for (const file of new Set([...ids, ...attachments])) {
        const category = ledgerKind(file)!;
        const selected =
          category === "ledger-records" ? selection.includeLedgerRecords : selection.includeLedgerAttachments;
        const reason = exclude(file);
        if (!selected) skipped.set(file, category === "ledger-records" ? "账本正文未勾选" : "账本附件未勾选");
        else if (!ids.has(file)) skipped.set(file, "账本快照未核验此文件");
        else if (reason !== undefined) skipped.set(file, "命中现有排除规则 " + reason);
        else {
          skipped.delete(file);
          planned.push({
            path: file,
            category,
            source: projected.has(file) ? "projection" : "owner-snapshot",
            detail: projected.has(file)
              ? file === ".huhu/ledger/books.json"
                ? "账本索引便携投影：不含本机恢复回执"
                : selection.includeLedgerAttachments
                  ? "账本正文便携投影：不含本机导入回执"
                  : "账本正文脱附投影：去掉凭证关联、元数据和本机导入回执"
              : "经账本索引完整性核对的资料",
          });
        }
      }
      if (selection.includeLedgerRecords && !selection.includeLedgerAttachments)
        notices.push("账本正文单独选择时使用脱附投影，不含凭证字节、关联、元数据或本机操作回执；不会改动本地账本。");
      if (selection.includeLedgerAttachments && !selection.includeLedgerRecords)
        notices.push("仅选择凭证原件不会自动纳入账本正文；目标如无对应账本，凭证无法独立关联。");
      if (
        selection.includeLedgerRecords &&
        selection.includeLedgerAttachments &&
        [...attachments].some((file) => exclude(file) !== undefined)
      )
        notices.push(
          "现有排除规则命中本次账本凭证，正文和附件同时发送会缺少关联文件。请改选脱附正文或仅附件，再重新确认。",
        );
      if (!ids.size) notices.push("账本当前没有已核验的资料。");
    }
  }
  if (selection.includeMcpPortable) {
    let mcp: Awaited<ReturnType<SyncScopeSources["mcp"]>> = null;
    try {
      mcp = (await sources?.mcp(signal)) ?? null;
    } catch {
      signal.throwIfAborted();
    }
    signal.throwIfAborted();
    const exported = portableDeclaration.safeParse(mcp?.document);
    if (
      !mcp ||
      !exported.success ||
      !Number.isSafeInteger(mcp.rejectedCount) ||
      mcp.rejectedCount < 0 ||
      new Set(exported.data.sources.map(({ namespace }) => namespace)).size !== exported.data.sources.length
    ) {
      skipped.set(MCP_PORTABLE_SYNC_PATH, "MCP 来源或可移植白名单尚未核验");
    } else {
      sourceRevisions.mcp = createHash("sha256").update(JSON.stringify(exported.data)).digest("hex");
      const rule = exclude(MCP_PORTABLE_SYNC_PATH);
      if (rule !== undefined) skipped.set(MCP_PORTABLE_SYNC_PATH, "命中现有排除规则 " + rule);
      else {
        skipped.delete(MCP_PORTABLE_SYNC_PATH);
        planned.push({
          path: MCP_PORTABLE_SYNC_PATH,
          category: "mcp-portable",
          source: "portable",
          detail: `${exported.data.sources.length} 个来源声明：仅命名空间与传输类型；换机须重新授权`,
        });
      }
      if (mcp.rejectedCount) notices.push(`${mcp.rejectedCount} 个未通过来源定义校验的条目已跳过。`);
    }
    skipped.set(
      ".huhu/mcp/",
      "原 MCP 配置、cwd、命令与参数、URL/请求头、环境变量、秘密、凭据、本机授权和工具开放决定不纳入",
    );
  }
  // No approval ID, no persistence, no send. Existing automatic/manual
  // default scopes remain the only admitted outbound path.
  signal.throwIfAborted();
  if (planned.length > 20000 || skipped.size > 20000) throw errors.invalidInput("同步候选超过完整预览上限");
  return SyncScopePreviewSchema.parse({
    selection,
    revision,
    head,
    destination,
    sourceRevisions,
    planned,
    skipped: [...skipped].map(([path, reason]) => ({ path, reason })),
    notices,
    draftOnly: true,
  });
}
