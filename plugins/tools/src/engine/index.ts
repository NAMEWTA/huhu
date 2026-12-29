import { errors, isWorkbenchCaller, PluginManifestSchema } from "@huhu/contracts";
import { bindCapability, type CapabilityContext, type PluginEntry } from "@huhu/kernel";
import manifestFile from "../../huhu-plugin.json" with { type: "json" };
import { fileProblem } from "../shared.js";
import { recognize, search } from "./deepseek.js";
import { descriptors } from "./descriptors.js";
import { Uploads } from "./uploads.js";

export const toolsDescriptors = Object.values(descriptors);

function owner(context: CapabilityContext, id: string) {
  if (!isWorkbenchCaller(context.caller) || context.delegatedBy || context.session)
    throw errors.permissionDenied("tools");
  context.signal.throwIfAborted();
  context.assertCapabilityCurrent?.();
  return JSON.stringify([context.caller, context.subject, id]);
}

export function createToolsPlugin(): PluginEntry {
  return {
    manifest: PluginManifestSchema.parse(manifestFile),
    apply(ctx, api) {
      const uploads = new Uploads();
      const lifetime = new AbortController();
      const sent = new Map<string, number>();
      let processing = false;
      ctx.effect(() => () => {
        lifetime.abort();
        uploads.clear();
        sent.clear();
      });

      // A lost response must not trigger a second paid request. Keep identifiers only.
      async function run<T>(context: CapabilityContext, send: (signal: AbortSignal) => Promise<T>) {
        const operation = owner(context, context.idempotencyKey ?? context.requestId);
        const now = Date.now();
        for (const [id, time] of sent) if (time < now - 30 * 60_000) sent.delete(id);
        if (sent.has(operation)) throw errors.invalidInput("该请求已提交，请先核对 DeepSeek 用量。");
        if (processing) throw errors.invalidInput("工具正在处理另一个请求，请等待完成。");
        processing = true;
        sent.set(operation, now);
        try {
          const result = await send(AbortSignal.any([lifetime.signal, context.signal]));
          context.assertCapabilityCurrent?.();
          return result;
        } finally {
          processing = false;
        }
      }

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
          return run(context, (signal) => recognize(input, uploads.take(id, input.size), signal));
        }),
      );
      api.defineCapability(
        bindCapability(descriptors.search, (context, input) => run(context, (signal) => search(input, signal))),
      );
    },
  };
}
