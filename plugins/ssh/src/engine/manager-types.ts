import type { EventPayload, EventType } from "@huhu/contracts";
import type { Duplex } from "node:stream";
import type { Client, ClientChannel, SFTPWrapper } from "ssh2";
import type { HuhuApi, WebSessionPrincipal } from "@huhu/kernel";
import type { ConnectionHop, ConnectionStatus, HostKeyPrompt, SshAuthenticationPrompt } from "../shared/trust.js";
import type { ConnectionAuth, ManagedHost } from "./host-configurations.js";
import type { ShellDirectory } from "./shell-directory.js";
import type { ConnectionPreferences, ReconnectProgress } from "../shared/preferences.js";
import type { DraftConnectionResult } from "../shared/draft-connection.js";
import type { EffectiveProxy } from "./outbound-proxies.js";
import type { DeviceProxies } from "./device-proxies.js";

export interface AuditEntry {
  at: string;
  hostId: string;
  action: string;
  result: "ok" | "failed" | "cancelled" | "unknown";
  detail: string;
}

export type ExternalAudit = AuditEntry & { owner: string; routeRevision: string };

export interface SshDeps {
  hosts: { list(): ManagedHost[] | Promise<ManagedHost[]> };
  knownHostsFile: string | undefined;
  knownHostsFiles?: HuhuApi["vault"]["files"];
  auditDir: string;
  externalAudit?: { directory: string; vaultInstance: string };
  withManagedAuth: (host: ManagedHost, connect: (auth: ConnectionAuth) => Promise<void>) => Promise<void>;
  publish<T extends EventType>(type: T, payload: EventPayload<T>): void;
  now(): Date;
  connectionPreferences?(): ConnectionPreferences;
  onConnectionRemoved?(): void;
  outbound?: {
    resolve(host: ManagedHost): EffectiveProxy;
    dial(
      profile: NonNullable<EffectiveProxy["profile"]>,
      target: { host: string; port: number },
      signal: AbortSignal,
      assertCurrent: () => void,
    ): Promise<Duplex>;
  };
  deviceProxy?: { commands: DeviceProxies; currentRoute(hostId: string): string };
  decisionTimeoutMs?: number;
}

export interface Conn {
  slot: string;
  hostId: string;
  attemptId: string;
  routeIdentity: string;
  clients: Client[];
  target: Client;
  route: ConnectionHop[];
  reconnected: boolean;
  recovery?: WorkspaceRecovery;
  fileHolders?: number;
  ownerReleased?: true;
}
export type WorkspaceRecovery = {
  reopen(route: string, signal: AbortSignal): Promise<void>;
  failed(error: unknown): void;
};
export type ReconnectPlan = {
  connection: Conn;
  cancel: AbortController;
  progress: ReconnectProgress;
  timer?: NodeJS.Timeout;
};
export type Attempt = {
  slot?: string;
  purpose?: "pane" | "shell" | "files";
  id: string;
  hostId: string;
  signal: AbortSignal;
  requirePromptId: boolean;
  quick?: { host: ManagedHost; auth: ConnectionAuth };
  report?: (status: ConnectionStatus) => void;
  expectedTarget?: string;
  reconnectRoute?: string;
  routeTarget?: string;
  publicProbe?: { validate(): void; challenge(prompt: PublicAuthenticationPrompt): void };
  draft?: {
    authenticate(connect: (auth: ConnectionAuth) => Promise<void>): Promise<void>;
    validate?: (() => void) | undefined;
    reachable?: Extract<DraftConnectionResult, { state: "reachable" }>;
  };
  pending?: { prompt: HostKeyPrompt; answer(accept: boolean, remember: boolean): void } | undefined;
  publicAuthentication?: { prompt: PublicAuthenticationPrompt; answer(responses: string[] | null): void } | undefined;
  authentication?:
    | { prompt: SshAuthenticationPrompt; answer(answers: string[] | null, cancel?: boolean): void }
    | undefined;
  changed?: HostKeyPrompt;
  route?: ConnectionHop[];
  outbound?: EffectiveProxy;
  validateRoute?: () => void;
};
type PublicChallengeIdentity = { promptId: string; hop: number; serverHostId: string; expiresAt: string };
export type PublicAuthenticationPrompt = PublicChallengeIdentity &
  (
    | { method: "password" }
    | { method: "keyboard-interactive"; instructions: string; prompts: { label: string; echo: boolean }[] }
  );
export type DialResult = { attemptId: string; connection: Conn };
export type PrivilegedFileLease = { channel: SFTPWrapper; lifetime: AbortController; tail: Promise<void> };
export type SftpSource = {
  hostId: string;
  connectionId: string;
  fileSessionId: string;
  signal: AbortSignal;
  externalClient?: Client;
  privileged?: PrivilegedFileLease;
};
export type ForwardOwner = (status: ConnectionStatus) => void;
export type ForwardDial = {
  id: string;
  abort: AbortController;
  owners: Set<ForwardOwner>;
  status?: ConnectionStatus;
  ready: Promise<Client>;
};
export type ForwardLease = {
  id: string;
  client: Client;
  routeIdentity: string;
  kind: "borrowed" | "dedicated";
  holders(): number;
  validate(): Promise<void>;
  release(): void;
};
export type MonitorConnection = Pick<ForwardLease, "id" | "client" | "release" | "routeIdentity"> & {
  onClose(notify: () => void): () => void;
};

export interface ShellInfo {
  id: string;
  hostId: string;
  name: string;
  state: "running" | "ended";
  createdAt: string;
}
export interface ShellRec extends ShellInfo {
  channel: ClientChannel;
  webOwner?: WebSessionPrincipal;
  directory?: ShellDirectory;
  buffer: Buffer[];
  bufferSize: number;
  replayTruncated?: true;
  viewers: Set<(b: Buffer) => void>;
  closers: Set<() => void>;
}
export const isQuickHost = (hostId: string) => hostId.startsWith("host-quick-");

export const describeHost = ({ id, name, host, port }: ManagedHost) => ({ id, name, host, port });
