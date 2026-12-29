import { createHash, randomUUID } from "node:crypto";
import { errors, isWorkbenchCaller, PluginManifestSchema } from "@huhu/contracts";
import { bindCapability, type CapabilityContext, type PluginEntry } from "@huhu/kernel";
import manifestFile from "../../huhu-plugin.json" with { type: "json" };
import { fileProblem } from "../shared.js";
import { deepSeekCredentials, type ToolsCredentialHost } from "./credentials.js";
import { recognize, search } from "./deepseek.js";
import { descriptors, type ToolCredential } from "./descriptors.js";
import { Uploads } from "./uploads.js";

export const toolsDescriptors = Object.values(descriptors);

export function createToolsPlugin(host: (ToolsCredentialHost & { vaultInstance: string }) | undefined): PluginEntry {
  // A copied Vault keeps its public ID but gets a different operation ledger owner.
  const receiptScope = createHash("sha256")
    .update(JSON.stringify(["tools.deepseek", host?.vaultInstance ?? randomUUID()]))
    .digest("base64url");
  return {
    manifest: PluginManifestSchema.parse(manifestFile),
    apply(ctx, api) {
      const uploads = new Uploads();
      const lifetime = new AbortController();
      const credentials = deepSeekCredentials(host, lifetime.signal);
      const sent = new Map<string, number>();
      let processing = false;
      ctx.effect(() => () => {
        lifetime.abort();
        uploads.clear();
        sent.clear();
      });

      function assertWorkbench(context: CapabilityContext) {
        if (!isWorkbenchCaller(context.caller) || context.delegatedBy || context.session)
          throw errors.permissionDenied("tools");
        if (lifetime.signal.aborted) throw errors.pluginDisabled("tools");
        context.signal.throwIfAborted();
        context.assertCapabilityCurrent?.();
      }

      function owner(context: CapabilityContext, id: string) {
        assertWorkbench(context);
        return JSON.stringify([context.caller, context.subject, id]);
      }

      // A lost response must not trigger a second paid request. Keep identifiers only.
      async function run<T>(
        context: CapabilityContext,
        credential: ToolCredential,
        send: (apiKey: string, signal: AbortSignal) => Promise<T>,
      ) {
        const operation = owner(context, context.idempotencyKey ?? context.requestId);
        const now = Date.now();
        for (const [id, time] of sent) if (time < now - 30 * 60_000) sent.delete(id);
        if (sent.has(operation)) throw errors.invalidInput("该请求已提交，请先核对 DeepSeek 用量。");
        if (processing) throw errors.invalidInput("工具正在处理另一个请求，请等待完成。");
        processing = true;
        sent.set(operation, now);
        try {
          const result = await credentials.use(context, credential, send);
          assertWorkbench(context);
          return result;
        } finally {
          processing = false;
        }
      }

      api.defineCapability(
        bindCapability(descriptors.read, async (context) => {
          assertWorkbench(context);
          const status = await credentials.read();
          assertWorkbench(context);
          return { ...status, receiptScope };
        }),
      );
      api.defineCapability(
        bindCapability(descriptors.configure, async (context, input) => {
          assertWorkbench(context);
          const status = await credentials.configure(context, input);
          api.events.publish("entity.changed", { kind: "tools-deepseek", id: "default", op: "updated" });
          return status;
        }),
      );
      api.defineCapability(
        bindCapability(descriptors.stage, (context, input) =>
          uploads.append(owner(context, input.uploadId), input.offset, input.data),
        ),
      );
      api.defineCapability(
        bindCapability(descriptors.discard, (context, input) => ({
          discarded: uploads.discard(owner(context, input.uploadId)),
        })),
      );
      api.defineCapability(
        bindCapability(descriptors.recognize, (context, input) => {
          const id = owner(context, input.uploadId);
          const problem = fileProblem(input.fileName, input.size);
          if (problem) throw errors.invalidInput(problem);
          return run(context, input.credential, (apiKey, signal) =>
            recognize(input, uploads.take(id, input.size), apiKey, signal),
          );
        }),
      );
      api.defineCapability(
        bindCapability(descriptors.search, (context, input) =>
          run(context, input.credential, (apiKey, signal) => search(input, apiKey, signal)),
        ),
      );
    },
  };
}
