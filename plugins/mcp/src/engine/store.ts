import { type CapabilityContext, canonicalJson } from "@huhu/kernel";
import { createHash } from "node:crypto";
import {
  errors,
  McpExecutionApprovalSchema,
  McpPublishPolicySchema,
  McpSourceSchema,
  type McpSource,
} from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { secretArgument } from "./diagnostics.js";

const sourceFile = ".huhu/mcp/sources.json";
const credentialBinding = z.object({ reference: z.string().min(1) });
const safeSource = McpSourceSchema.refine(
  ({ configuration }) =>
    configuration.transport !== "stdio" || ![configuration.command, ...configuration.args].some(secretArgument),
);
const dataSchema = z.strictObject({
  format: z.literal(1),
  revision: z.int().nonnegative(),
  sources: z.array(safeSource),
  namespaces: z.record(z.string(), z.string()),
  connectionRevisions: z.record(z.string(), z.int().nonnegative()),
  publicKeys: z.record(z.string(), z.string()).default({}),
  policy: McpPublishPolicySchema,
});
const storedData = dataSchema.extend({ sources: z.array(z.unknown()) });
type Data = z.infer<typeof dataSchema>;

const emptyData = (): Data => ({
  format: 1,
  revision: 0,
  sources: [],
  namespaces: {},
  connectionRevisions: {},
  publicKeys: {},
  policy: { revision: 0, catalogRevision: 0, selected: [] },
});

const boundApproval = McpExecutionApprovalSchema.extend({ sourceRevision: z.int().positive() });
const approvalFile = z.strictObject({
  format: z.literal(1),
  approvals: z.array(z.unknown()).transform((entries) =>
    entries.flatMap((entry) => {
      const valid = boundApproval.safeParse(entry);
      return valid.success ? [valid.data] : [];
    }),
  ),
});

export function checkMutation(context: Pick<CapabilityContext, "signal" | "assertCapabilityCurrent">) {
  context.signal.throwIfAborted();
  context.assertCapabilityCurrent?.();
}

export class McpSourceStore {
  constructor(
    readonly files: VaultFiles,
    private readonly local: { path: string; vaultInstance: string; hostId: string } | undefined,
  ) {}

  // Invalid records never leave the store. Preserve their slots on unrelated
  // writes so a single externally edited source cannot erase its neighbours.
  private load() {
    const rejected = new Map<number, unknown>();
    try {
      const saved = this.files.read(sourceFile);
      if (!saved) return { data: emptyData(), version: null, rejected };
      const raw = storedData.parse(JSON.parse(saved.bytes.toString("utf8")));
      const sources = raw.sources.flatMap((row, index) => {
        const parsed = safeSource.safeParse(row);
        // The stable namespace is reserved for the ID assigned at creation.
        if (
          parsed.success &&
          parsed.data.sourceId.trim() &&
          raw.namespaces[parsed.data.namespace] === parsed.data.sourceId
        )
          return [parsed.data];
        rejected.set(index, row);
        return [];
      });
      return { data: { ...raw, sources }, version: saved.version, rejected };
    } catch {
      throw errors.invalidInput("MCP 来源配置无法读取");
    }
  }

  read() {
    const { data, version, rejected } = this.load();
    const rejectedIds = new Set<string>();
    const rejectedReferences = new Set<string>();
    for (const row of rejected.values()) {
      if (!row || typeof row !== "object") continue;
      if ("sourceId" in row && typeof row.sourceId === "string" && row.sourceId.trim()) rejectedIds.add(row.sourceId);
      // A damaged ID or transport must not invalidate a surviving binding.
      if (!("configuration" in row) || !row.configuration || typeof row.configuration !== "object") continue;
      for (const field of ["authentication", "credentialEnvironment"]) {
        const binding = credentialBinding.safeParse(Reflect.get(row.configuration, field));
        if (binding.success) rejectedReferences.add(binding.data.reference);
      }
    }
    return { data, version, rejectedCount: rejected.size, rejectedIds, rejectedReferences };
  }

  source(id: string): McpSource {
    const { data, rejectedIds } = this.read();
    const source = data.sources.find((item) => item.sourceId === id);
    if (source) return source;
    if (rejectedIds.has(id)) throw errors.invalidInput("来源配置无效或含明文凭据，已拒绝读取");
    throw errors.notFound("MCP 来源不存在");
  }

  fingerprint(source: McpSource, data = this.read().data): string {
    return createHash("sha256")
      .update(canonicalJson([source.sourceId, data.connectionRevisions[source.sourceId] ?? 0, source.configuration]))
      .digest("hex");
  }

  async change(context: CapabilityContext, update: (data: Data) => void, validate = () => {}): Promise<Data> {
    this.files.assertWritable();
    checkMutation(context);
    const { data, version, rejected } = this.load();
    update(data);
    data.revision++;
    const saved = storedData.parse(dataSchema.parse(data));
    for (const [index, row] of rejected) saved.sources.splice(index, 0, row);
    await this.files.write(sourceFile, Buffer.from(JSON.stringify(saved) + "\n"), {
      expectedVersion: version,
      beforeCommit: () => {
        checkMutation(context);
        validate();
      },
    });
    return data;
  }

  private localApprovals() {
    const saved = this.local && this.files.read(this.local.path);
    const approvals = saved ? approvalFile.safeParse(parseLocal(saved.bytes)) : undefined;
    if (saved && !approvals?.success) throw errors.invalidInput("MCP 本机执行许可无法读取");
    return { version: saved?.version ?? null, approvals: approvals?.data?.approvals ?? [] };
  }

  approval(source: McpSource) {
    const configurationFingerprint = this.fingerprint(source);
    const local = this.local;
    let saved: z.infer<typeof boundApproval> | undefined;
    if (local) {
      try {
        saved = this.localApprovals().approvals.find(
          (entry) =>
            entry.sourceId === source.sourceId &&
            entry.vaultInstance === local.vaultInstance &&
            entry.hostId === local.hostId &&
            entry.authenticationRevision === 0 &&
            (["initialize", "discover", "call"] as const).every((operation) => entry.operations.includes(operation)),
        );
      } catch {
        // An unreadable local grant cannot authorize execution.
      }
    }
    return {
      sourceRevision: source.revision,
      configurationFingerprint,
      authorizedFingerprint: saved?.configurationFingerprint ?? null,
      approved:
        !this.files.readOnly &&
        saved?.sourceRevision === source.revision &&
        saved.configurationFingerprint === configurationFingerprint,
    };
  }

  approved(source: McpSource) {
    const latest = this.source(source.sourceId);
    return (
      latest.revision === source.revision &&
      canonicalJson(latest.configuration) === canonicalJson(source.configuration) &&
      this.approval(latest).approved
    );
  }

  // A local name/enable toggle changes optimistic concurrency, but never the
  // executable. Advance only an exact prior grant, using its own CAS version.
  async advanceApproval(context: CapabilityContext, previous: McpSource, next: McpSource) {
    if (
      !this.local ||
      previous.configuration.transport !== "stdio" ||
      canonicalJson(previous.configuration) !== canonicalJson(next.configuration)
    )
      return;
    const fingerprint = this.fingerprint(next);
    const local = this.localApprovals();
    const grant = local.approvals.find(
      (entry) =>
        entry.sourceId === next.sourceId &&
        entry.hostId === this.local?.hostId &&
        entry.vaultInstance === this.local?.vaultInstance &&
        entry.sourceRevision === previous.revision &&
        entry.configurationFingerprint === fingerprint,
    );
    if (!grant) return;
    grant.sourceRevision = next.revision;
    await this.writeApprovals(context, next, fingerprint, local);
  }

  async setApproval(context: CapabilityContext, source: McpSource, fingerprint: string, enabled: boolean) {
    this.files.assertWritable();
    checkMutation(context);
    const local = this.local;
    if (!local) throw errors.permissionDenied("当前设备不能保存 MCP 执行许可");
    const previous = this.localApprovals();
    const approvals = previous.approvals.filter(({ sourceId }) => sourceId !== source.sourceId);
    if (enabled)
      approvals.push({
        sourceId: source.sourceId,
        sourceRevision: source.revision,
        hostId: local.hostId,
        vaultInstance: local.vaultInstance,
        configurationFingerprint: fingerprint,
        authenticationRevision: 0,
        operations: ["initialize", "discover", "call"],
      });
    await this.writeApprovals(context, source, fingerprint, { version: previous.version, approvals });
  }

  private async writeApprovals(
    context: CapabilityContext,
    source: McpSource,
    fingerprint: string,
    { version, approvals }: ReturnType<McpSourceStore["localApprovals"]>,
  ) {
    const assertSource = () => {
      const current = this.source(source.sourceId);
      if (current.revision !== source.revision || this.fingerprint(current) !== fingerprint)
        throw errors.versionConflict(String(current.revision));
    };
    assertSource();
    await this.files.write(this.local!.path, Buffer.from(JSON.stringify({ format: 1, approvals }) + "\n"), {
      expectedVersion: version,
      beforeCommit: () => {
        checkMutation(context);
        assertSource();
      },
    });
  }
}

function parseLocal(bytes: Buffer): unknown {
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    return undefined;
  }
}
