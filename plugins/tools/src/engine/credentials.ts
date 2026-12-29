import { errors, HuhuError } from "@huhu/contracts";
import {
  CredentialError,
  ModuleCredentials,
  type CapabilityContext,
  type CredentialOwner,
  type CredentialSummary,
} from "@huhu/kernel";
import { z } from "zod";
import { apiKeyPattern } from "../shared.js";
import { toolsEndpoint } from "./deepseek.js";
import type { descriptors, KeyStatus, ToolCredential } from "./descriptors.js";

export type ToolsCredentialHost = Pick<CredentialOwner<unknown>, "vault" | "protection">;
type Edit = z.infer<typeof descriptors.configure.input>;
const definition = z.strictObject({});
const pluginId = "tools.deepseek";
const purpose = "api-key";
const entityId = "default";

function conflict() {
  return new HuhuError("VERSION_CONFLICT", "资料库中的 DeepSeek 密钥已更改，请重新读取密钥状态。");
}

function unavailable() {
  return errors.invalidInput("资料库中的 DeepSeek 密钥不可用，请检查密钥状态或仅为本次请求输入密钥。");
}

function status(entry: CredentialSummary | undefined, writable: boolean): KeyStatus {
  return { revision: entry?.revision ?? null, state: entry?.authState[purpose] ?? "unconfigured", writable };
}

export function deepSeekCredentials(host: ToolsCredentialHost | undefined, lifetime: AbortSignal) {
  const store =
    host &&
    new ModuleCredentials({
      ...host,
      pluginId,
      definition,
      targets: () => ({ [purpose]: toolsEndpoint }),
    });
  const writable = !!host && !host.vault.readOnly;
  if (store && writable) void store.recover().catch(() => undefined);
  let replacement = new AbortController();

  async function read(): Promise<KeyStatus> {
    if (!store) return { revision: null, state: "temporarily-unavailable", writable: false };
    try {
      return status(
        (await store.list()).find((entry) => entry.entityId === entityId),
        writable,
      );
    } catch (error) {
      const corrupt = error instanceof CredentialError && error.code === "corrupt";
      return { revision: null, state: corrupt ? "corrupt" : "temporarily-unavailable", writable };
    }
  }

  async function configure(context: CapabilityContext, { expectedRevision, key }: Edit): Promise<KeyStatus> {
    if (!context.intentKey) throw errors.invalidInput("请提供保存或清除密钥的操作意图键。");
    if (!store) throw unavailable();
    if (!writable) throw errors.readOnlyVault();
    try {
      const saved = await store.save({
        entityId,
        expectedRevision,
        definition: {},
        actions: [key.action === "replace" ? { purpose, ...key, reconfigure: true } : { purpose, ...key }],
        signal: AbortSignal.any([context.signal, lifetime]),
        isCurrent: () => {
          context.assertCapabilityCurrent?.();
          return !lifetime.aborted;
        },
      });
      replacement.abort();
      replacement = new AbortController();
      return status(saved, writable);
    } catch (error) {
      context.assertCapabilityCurrent?.();
      if (error instanceof CredentialError && error.code === "conflict") throw conflict();
      if (error instanceof CredentialError && error.code !== "storage-failed")
        throw errors.invalidInput("未能更新 DeepSeek 密钥，请检查资料库的凭据状态。");
      throw new HuhuError("INTERNAL", "无法确认 DeepSeek 密钥是否已更新，请核对原操作。", {
        retryable: false,
        details: { outcome: "unknown" },
      });
    }
  }

  async function use<T>(
    context: CapabilityContext,
    credential: ToolCredential,
    send: (apiKey: string, signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const signal = AbortSignal.any([lifetime, context.signal]);
    if (credential.source === "input") return send(credential.apiKey, signal);
    if (!host || !store) throw unavailable();
    if (!writable) throw errors.readOnlyVault();
    // A pull changes the definition on disk without going through this plugin's replacement controller.
    const current = () => {
      try {
        return (
          ModuleCredentials.readPortableDefinition(host.vault.files, pluginId, definition, entityId)?.revision ===
          credential.revision
        );
      } catch {
        return false;
      }
    };
    if (!current()) throw conflict();
    const active = AbortSignal.any([signal, replacement.signal]);
    const result = await store
      .use(entityId, [purpose], async (_, values, revision) => {
        if (revision !== credential.revision || active.aborted || !current()) return { error: conflict() };
        const apiKey = values.get(purpose);
        if (!apiKey || !apiKeyPattern.test(apiKey)) return { error: unavailable() };
        // ModuleCredentials wraps thrown errors. Preserve the provider's local, sanitized diagnostics.
        try {
          context.assertCapabilityCurrent?.();
          return { value: await send(apiKey, active) };
        } catch (error) {
          return { error };
        }
      })
      .catch((error: unknown) => {
        if (error instanceof CredentialError && (error.code === "not-found" || error.code === "unconfigured"))
          throw conflict();
        throw unavailable();
      });
    if ("error" in result) throw result.error;
    if (active.aborted || !current())
      throw new HuhuError("VERSION_CONFLICT", "DeepSeek 请求已失效，可能已计费，请先核对用量。");
    return result.value;
  }

  return { read, configure, use };
}
