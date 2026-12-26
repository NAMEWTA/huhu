import { CapabilityIntentKeySchema } from "@huhu/contracts";
import { sshCredentialStorage } from "@huhu/kernel";
import { z } from "zod";
import { AuthKind, Purpose } from "../shared/host-auth.js";
import { SshKeyId } from "../shared/key-library.js";

export const { SshHostProfile, OwnedHostId, HostDefinition } = sshCredentialStorage;
export type SshHostProfile = z.infer<typeof SshHostProfile>;

const CredentialPatch = z.discriminatedUnion("action", [
  z.strictObject({ purpose: Purpose, action: z.literal("keep") }),
  z.strictObject({
    purpose: Purpose,
    action: z.literal("replace"),
    value: z.string().min(1),
    reconfigure: z.literal(true).optional(),
  }),
  z.strictObject({ purpose: Purpose, action: z.literal("clear") }),
]);

export const SshRouteRevision = z.string().regex(/^[0-9a-f]{64}$/);
export const HostMutationBinding = z.strictObject({
  routeRevision: SshRouteRevision,
  intentKey: CapabilityIntentKeySchema,
});
const Revision = z.uuidv4();
const CredentialState = z.enum([
  "unconfigured",
  "configured",
  "temporarily-unavailable",
  "needs-reconfiguration",
  "corrupt",
]);
const AuthState = z.record(z.string(), CredentialState);

export type HostDefinition = z.infer<typeof HostDefinition>;
export const ConfigureHost = z.strictObject({
  ...SshHostProfile.shape,
  routeDisabled: z.boolean().optional(),
  viaShell: z.boolean().optional(),
  hostId: OwnedHostId.optional(),
  expectedRevision: Revision.nullable(),
  authKind: AuthKind,
  keyId: SshKeyId.nullable().optional(),
  credentials: z.array(CredentialPatch).default([]),
});
export type ConfigureHost = z.infer<typeof ConfigureHost>;
export const HostRevision = z.strictObject({ hostId: OwnedHostId, expectedRevision: Revision });
export const CopyHost = HostRevision.extend({ name: z.string() });
export const HostAuthSummary = z.object({
  hostId: OwnedHostId,
  revision: Revision,
  authKind: AuthKind,
  configured: z.boolean(),
  authState: AuthState,
});
export const PublicHostMutation = HostAuthSummary.pick({ hostId: true, revision: true });
export const ManagedHostView = z.object({
  ...SshHostProfile.shape,
  id: OwnedHostId,
  auth: z.object({ kind: AuthKind, source: z.literal("ssh") }),
  keyId: SshKeyId.optional(),
  revision: Revision,
  authState: AuthState,
  configured: z.boolean(),
});
