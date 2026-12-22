import { type CapabilityContext, canonicalJson } from "@huhu/kernel";
import { createHash } from "node:crypto";
import { errors, McpExecutionApprovalSchema, McpPublishPolicySchema, McpSourceSchema, type McpSource } from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { secretArgument } from "./diagnostics.js";

const sourceFile = ".huhu/mcp/sources.json";
const dataSchema = z.strictObject({
  format: z.literal(1),
  revision: z.int().nonnegative(),
  // A vault can be edited outside this engine. Do not forward embedded credentials
  // to previews, editors, manual exports or diagnostics through that path.
  sources: z.array(McpSourceSchema.refine(({ configuration }) => configuration.transport !== "stdio" || ![configuration.command, ...configuration.args].some(secretArgument))),
  namespaces: z.record(z.string(), z.string()),
  connectionRevisions: z.record(z.string(), z.int().nonnegative()),
  publicKeys: z.record(z.string(), z.string()).default({}),
  policy: McpPublishPolicySchema,
});
type Data = z.infer<typeof dataSchema>;

const emptyData = (): Data => ({ format: 1, revision: 0, sources: [], namespaces: {}, connectionRevisions: {}, publicKeys: {}, policy: { revision: 0, catalogRevision: 0, selected: [] } });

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

  read(): { data: Data; version: string | null } {
    try {
      const saved = this.files.read(sourceFile);
      if (!saved) return { data: emptyData(), version: null };
      return { data: dataSchema.parse(JSON.parse(saved.bytes.toString("utf8"))), version: saved.version };
    } catch {
      throw errors.invalidInput("MCP 来源配置无法读取");
    }
  }

  source(id: string): McpSource {
    const source = this.read().data.sources.find(({ sourceId }) => sourceId === id);
    if (!source) throw errors.notFound("MCP 来源不存在");
    return source;
  }

  fingerprint(source: McpSource, data = this.read().data): string {
    return createHash("sha256")
      .update(canonicalJson([source.sourceId, data.connectionRevisions[source.sourceId] ?? 0, source.configuration]))
      .digest("hex");
  }

  async change(context: CapabilityContext, update: (data: Data) => void, validate = () => {}): Promise<Data> {
    this.files.assertWritable();
    checkMutation(context);
    const { data, version } = this.read();
    update(data);
    data.revision++;
    await this.files.write(sourceFile, Buffer.from(JSON.stringify(dataSchema.parse(data)) + "\n"), {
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
      approved: !this.files.readOnly && saved?.sourceRevision === source.revision && saved.configurationFingerprint === configurationFingerprint,
    };
  }

  approved(source: McpSource) {
    const latest = this.source(source.sourceId);
    return latest.revision === source.revision && canonicalJson(latest.configuration) === canonicalJson(source.configuration) && this.approval(latest).approved;
  }

  // A local name/enable toggle changes optimistic concurrency, but never the
  // executable. Advance only an exact prior grant, using its own CAS version.
  async advanceApproval(context: CapabilityContext, previous: McpSource, next: McpSource) {
    if (!this.local || previous.configuration.transport !== "stdio" || canonicalJson(previous.configuration) !== canonicalJson(next.configuration)) return;
    const fingerprint = this.fingerprint(next);
    const local = this.localApprovals();
    const grant = local.approvals.find(
      (entry) => entry.sourceId === next.sourceId && entry.hostId === this.local?.hostId && entry.vaultInstance === this.local?.vaultInstance && entry.sourceRevision === previous.revision && entry.configurationFingerprint === fingerprint,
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

  private async writeApprovals(context: CapabilityContext, source: McpSource, fingerprint: string, { version, approvals }: ReturnType<McpSourceStore["localApprovals"]>) {
    const assertSource = () => {
      const current = this.source(source.sourceId);
      if (current.revision !== source.revision || this.fingerprint(current) !== fingerprint) throw errors.versionConflict(String(current.revision));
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
