import { errors } from "@huhu/contracts";
import {
  KnowledgeAccessGate,
  registerSystemCapabilities,
  toolResourceIds,
  type EventBus,
  type PluginPreferences,
} from "@huhu/kernel";
import { knowledgeAccessState } from "@huhu/plugin-notes/engine";
import { hasSavedSshHosts } from "@huhu/plugin-ssh/engine";
import type { BuiltinEngineContext } from "./builtin-engine-registry.js";

export function registerGateway(context: BuiltinEngineContext, events: EventBus, preferences: PluginPreferences) {
  const { vault, registry, plugins, exposure, knowledgeWriter, mcpListener, gatewayTokens, gatewayAudit } = context;
  let sshGrantTimer: NodeJS.Timeout | undefined;
  const publishToolAccess = () =>
    events.publish("entity.changed", { kind: "tool-access", id: "policy", op: "updated" });
  function scheduleSshGrantExpiry() {
    clearTimeout(sshGrantTimer);
    if (context.isClosing()) return;
    const policy = exposure.snapshot();
    const now = Date.now();
    const next = (policy.state === "ready" ? (policy.resources?.["ssh.management"] ?? []) : []).reduce(
      (earliest, { expiresOn }) => {
        if (!expiresOn) return earliest;
        const end = Date.parse(`${expiresOn}T00:00:00Z`) + 86_400_000;
        return end > now ? Math.min(earliest, end) : earliest;
      },
      Infinity,
    );
    if (!Number.isFinite(next)) return;
    sshGrantTimer = setTimeout(
      () => {
        if (Date.now() >= next) publishToolAccess();
        scheduleSshGrantExpiry();
      },
      Math.min(next - now, 2_147_483_647),
    ).unref();
  }
  const loadKnowledge = () => knowledgeAccessState(vault.files, knowledgeWriter, plugins.isEnabled("notes"));
  const knowledgeAccess = new KnowledgeAccessGate(vault.root, loadKnowledge, () =>
    Object.freeze([...toolResourceIds(exposure.snapshot(), "knowledge.scopes")]),
  );
  registerSystemCapabilities(
    registry,
    plugins,
    preferences,
    {
      snapshot: () => exposure.snapshot(),
      setMany: (changes, revision, assertCatalog, resources) =>
        exposure.setMany(changes, revision, assertCatalog, resources),
      publishPolicyChange: () => {
        scheduleSshGrantExpiry();
        publishToolAccess();
        if (knowledgeAccess.guard({ caller: "desktop", subject: "desktop" }).active)
          events.publish("knowledge.policyChanged", {});
      },
    },
    () => vault.files.assertWritable(),
    {
      tokens: gatewayTokens,
      mcp: {
        status: () => {
          const status = mcpListener.status();
          return { ...status, enabled: status.enabled && plugins.isEnabled("mcp") };
        },
        update: (settings) => {
          if (settings.enabled && !plugins.isEnabled("mcp")) throw errors.pluginDisabled("mcp");
          const status = mcpListener.update(settings);
          events.publish("entity.changed", { kind: "gateway", id: "mcp", op: "updated" });
          return status;
        },
      },
      audit: gatewayAudit,
      resourceValidators: {
        "ssh.hosts": (ids) => hasSavedSshHosts(vault.files, ids),
        "knowledge.scopes": (ids) => {
          try {
            const known = new Set(loadKnowledge().grants.map(({ scope }) => scope.scopeId));
            return ids.every((id) => known.has(id));
          } catch {
            return false;
          }
        },
      },
    },
    {
      admission: (id) => context.external.admission(id),
      contentDigest: (id) => context.external.contentDigest(id),
      trust: (id, digest) => context.external.trust(id, digest),
    },
  );
  return { knowledgeAccess, scheduleSshGrantExpiry, stop: () => clearTimeout(sshGrantTimer) };
}
