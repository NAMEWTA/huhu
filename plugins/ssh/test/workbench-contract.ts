import { workbenchNodes } from "./workbench-topology.js";

// Protocol examples are synthetic. Route and prompt revisions are opaque; clients echo the values returned by Engine.
export const baselineHostIds = {
  A: "host-owned-0000000000000000000000000000000a",
  B: "host-owned-0000000000000000000000000000000b",
  C: "host-owned-0000000000000000000000000000000c",
  D: "host-owned-0000000000000000000000000000000d",
} as const;

export const createHosts = workbenchNodes.map((node, index) => {
  const jump = workbenchNodes[index - 1];
  return {
    name: node.name,
    host: node.host,
    user: node.user,
    ...(jump && { jumpHostIds: [baselineHostIds[jump.name]] }),
    expectedRevision: null,
    authKind: "password",
    credentials: [{ purpose: "password", action: "replace", value: node.password }],
  } as const;
});

export const routeBinding = { hostId: baselineHostIds.D, routeRevision: "a".repeat(64) };
const challenge = { ...routeBinding, attemptId: "fixture-attempt", promptRevision: "b".repeat(64) };
export const trustQuestion = {
  promptId: "fixture-fingerprint-b",
  hop: 1,
  serverHostId: baselineHostIds.B,
  keyType: "ssh-ed25519",
  fingerprint: `SHA256:${"A".repeat(43)}`,
};
export const trustReply = { ...challenge, ...trustQuestion, accept: true };
export const keyboardQuestion = {
  promptId: "fixture-authenticator-c",
  hop: 2,
  serverHostId: baselineHostIds.C,
  expiresAt: "2026-11-30T00:02:00.000Z",
  instructions: "Enter a one-time response",
  prompts: [{ label: "Verification code", echo: false }],
};
export const keyboardReply = {
  ...challenge,
  promptId: keyboardQuestion.promptId,
  hop: keyboardQuestion.hop,
  serverHostId: keyboardQuestion.serverHostId,
  responses: ["042913"],
};

// Intended contract for tickets 04, 06, 08 and 09. These limits and names are exercised as production behavior there.
export const workbenchLimits = {
  routeNodes: 4,
  directJumpHosts: 1,
  challengeMs: 120_000,
  externalAttemptMs: 180_000,
  keyboardQuestions: 8,
  keyboardAnswerChars: 512,
  shellInputBytes: 16 * 1024,
  shellBufferedBytes: 4 * 1024 * 1024,
  execStreamBytes: 64 * 1024,
  execPageBytes: 16 * 1024,
  fileChunkBytes: 256 * 1024,
  fileBytes: 4 * 1024 ** 3,
  remotePathChars: 4096,
  forwardSockets: 64,
} as const;

export const managementGrant = {
  entry: "mcp-http",
  credentialId: "fixture-manager",
  expiresAt: "2026-12-31T00:00:00.000Z",
} as const;
export const fixtureTime = "2026-11-30T00:00:00.000Z";
export const managementCreate = { ...createHosts[0]!, intentKey: "fixture-create-host-a" };
export const createReceipt = { hostId: baselineHostIds.A, revision: "00000000-0000-4000-8000-00000000000a" };
export const ephemeralPasswordReply = {
  ...challenge,
  promptRevision: "c".repeat(64),
  hop: 3,
  serverHostId: baselineHostIds.D,
  promptId: "fixture-password-d",
  action: "answer",
  password: "fixture-only-this-attempt",
} as const;

export const restrictedSubjects = [
  { credentialId: "fixture-manager", selectedHosts: [], canCreate: true, canConnectD: true },
  {
    credentialId: "fixture-selected",
    selectedHosts: Object.values(baselineHostIds),
    canCreate: false,
    canConnectD: true,
  },
  { credentialId: "fixture-leaf-only", selectedHosts: [baselineHostIds.D], canCreate: false, canConnectD: false },
] as const;

const originalPolicy = {
  revision: 7,
  choices: { "ssh.connect": true, "ssh.hosts.configure": true },
  resources: { "ssh.hosts": [], "ssh.management": [], "knowledge.sources": ["fixture-source-1"] },
};
const sshPatch = { "ssh.hosts": Object.values(baselineHostIds), "ssh.management": [managementGrant] };
// The knowledge key is an unrelated opaque group in this fixture; M3 owns its production name and value schema.
const knowledgePatch = { "knowledge.sources": ["fixture-source-2"] };
export const policyChanges = {
  initial: originalPolicy,
  ssh: { expectedRevision: 7, resources: sshPatch },
  knowledge: { expectedRevision: 7, resources: knowledgePatch },
  knowledgeRetry: { expectedRevision: 8, resources: knowledgePatch },
  sshRetry: { expectedRevision: 8, resources: sshPatch },
  final: { revision: 9, choices: originalPolicy.choices, resources: { ...sshPatch, ...knowledgePatch } },
  clearSshManagement: { expectedRevision: 9, resources: { "ssh.management": [] } },
  afterClear: {
    revision: 10,
    choices: originalPolicy.choices,
    resources: { ...sshPatch, ...knowledgePatch, "ssh.management": [] },
  },
} as const;

export const uploadRequests = {
  start: {
    fileSessionId: "10000000-0000-4000-8000-000000000001",
    remotePath: "/home/test/示例.bin",
    size: 3,
    intentKey: "fixture-upload-start",
    overwrite: false,
  },
  chunk: {
    transferId: "10000000-0000-4000-8000-000000000002",
    offset: 0,
    dataBase64: "AQID",
    sha256: "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81",
  },
};
export const workbenchMethods = {
  passwordAnswer: "ssh.auth.password.respond",
  uploadStart: "ssh.transfers.upload.start",
  uploadChunk: "ssh.transfers.upload.chunk",
  uploadComplete: "ssh.transfers.upload.complete",
  uploadCancel: "ssh.transfers.upload.cancel",
  downloadChunk: "ssh.sftp.download",
  cliUpload: "huhu ssh upload",
  cliDownload: "huhu ssh download",
} as const;
