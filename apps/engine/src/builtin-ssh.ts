import path from "node:path";
import { PluginManifestSchema } from "@huhu/contracts";
import { builtinPluginMeta as meta } from "@huhu/contracts/builtin-plugin-meta";
import { VaultFiles } from "@huhu/vault";
import type { BuiltinEnginePluginEntry } from "./builtin-engine-registry.js";
import sshManifest from "@huhu/plugin-ssh/manifest" with { type: "json" };
import * as ssh from "@huhu/plugin-ssh/engine";
import { sshHostsWidget } from "@huhu/plugin-ssh/shared";

export const builtinSsh = {
  meta: meta.ssh,
  capabilities: Object.values(ssh.sshCapabilityDescriptors),
  homeWidget: { order: 1, definition: sshHostsWidget },
  backupParticipant: {
    snapshot: { sshPortablePackageFiles: ssh.sshPortablePackageFiles },
    validateStaging: ssh.validateSshPackage,
  },
  create: (d) => ({
    manifest: PluginManifestSchema.parse(sshManifest),
    apply: (ctx, api) => {
      ssh.apply(
        ctx,
        api,
        d.moduleCredentialHost ? { ...d.moduleCredentialHost, vault: d.vault } : undefined,
        !d.vault.files.readOnly && d.hasRootIdentity
          ? {
              runtimeDir: d.vault.runtimeDir,
              vaultInstance: d.mcpVaultInstance,
              retainActivity: d.retainLongOperation,
            }
          : undefined,
        {
          webPrincipal: d.publicAccess.principal,
          browserDownload: d.publicAccess.handles,
          ...(d.moduleCredentialHost && {
            knownHosts: {
              files: new VaultFiles(d.moduleCredentialHost.localRoot, undefined, d.vault.files.readOnly),
              file: path.join(
                d.moduleCredentialHost.localRoot,
                "ssh",
                d.moduleCredentialHost.localVaultInstanceId,
                "known_hosts",
              ),
            },
          }),
        },
      );
    },
  }),
} satisfies BuiltinEnginePluginEntry;
