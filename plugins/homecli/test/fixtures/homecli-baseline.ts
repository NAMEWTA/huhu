const vaultId = "vault-demo";
const engineDeviceId = "engine-device-demo";
const cwd = "/srv/app";
const terminalId = "t3";
const nativeSessionId = "7f082e22-b10e-4ad0-b2ba-c46c49622905";

export const homecliBaseline = {
  vaultId,
  engineDeviceId,
  workspaces: {
    ubuntu26: {
      host: { id: "host-ubuntu26", machine: "ubuntu26" },
      core: { id: "core-ubuntu26", session: "huhu-demo", generation: 1, ownership: "borrowed" },
      space: { id: "space-ubuntu26", name: "app", root: cwd, machineId: "host-ubuntu26", colorSlot: 0, hidden: false, revision: 4, createdAt: "2026-11-30T00:00:00Z" },
      view: {
        spaceId: "space-ubuntu26",
        version: 7,
        writable: true,
        layout: { tabs: [{ id: "tab-app", pane: { kind: "leaf", id: "pane-main", sessionId: "session-ubuntu26" } }] },
      },
      terminal: {
        id: terminalId,
        address: "ubuntu26/t3",
        cwd,
        created_ms: 1_796_024_000_000,
        pid: 4303,
        state: "live",
        finished_ms: null,
        exit_code: null,
      },
      access: "controller",
      history: { provider: "codex", profile: "work", nativeSessionId, revision: "rev-ubuntu26-1", body: "ubuntu26 builds the API." },
      task: { taskId: "task-demo", runId: "run-demo", attemptId: "task-attempt-1", sessionId: "session-ubuntu26", launchAttemptId: "launch-ubuntu26-1" },
    },
    box: {
      host: { id: "host-box", machine: "box" },
      core: { id: "core-box", session: "huhu-demo", generation: 1, ownership: "borrowed" },
      space: { id: "space-box", name: "app", root: cwd, machineId: "host-box", colorSlot: 1, hidden: false, revision: 4, createdAt: "2026-11-30T00:00:00Z" },
      view: {
        spaceId: "space-box",
        version: 7,
        writable: true,
        layout: { tabs: [{ id: "tab-app", pane: { kind: "leaf", id: "pane-main", sessionId: "session-box" } }] },
      },
      terminal: {
        id: terminalId,
        address: "box/t3",
        cwd,
        created_ms: 1_796_024_000_000,
        pid: 4303,
        state: "live",
        finished_ms: null,
        exit_code: null,
      },
      access: "observer",
      history: { provider: "codex", profile: "work", nativeSessionId, revision: "rev-box-1", body: "box runs integration tests." },
      task: null,
    },
  },
  localCore: { hostId: "host-local", id: "core-local-vault-demo", session: "huhu-vault-demo", generation: 1, ownership: "owned" },
  // These are expected outcomes for the later lease and workbench tests.
  closeCases: [
    { action: "release-view-or-lease", ownership: "owned", access: "controller", terminal: "preserve", core: "preserve" },
    { action: "release-view-or-lease", ownership: "borrowed", access: "controller", terminal: "preserve", core: "preserve" },
    { action: "close-pane-tab-or-space", ownership: "borrowed", access: "observer", terminal: "preserve", core: "preserve" },
    { action: "close-authorized-pane-tab-or-space", ownership: "borrowed", access: "controller", terminal: "terminate-targets", core: "preserve" },
    { action: "close-authorized-pane-tab-or-space", ownership: "owned", access: "controller", terminal: "terminate-targets", core: "preserve" },
    { action: "park-authorized-terminal", ownership: "borrowed", access: "controller", terminal: "preserve-disable-keep", core: "preserve" },
    { action: "remove-machine", ownership: "borrowed", access: "controller", terminal: "preserve", core: "preserve" },
  ],
  reconnectCases: [
    { observation: "transport-lost", result: "retain-layout-and-await-reconciliation", replayInput: false, replayLaunch: false },
    { observation: "same-core-and-process-after-fresh-snapshot", result: "reattach-to-original-address", replayInput: false, replayLaunch: false },
    { observation: "event-sequence-gap", result: "refetch-snapshot-before-applying-events", replayInput: false, replayLaunch: false },
    { observation: "old-connection-callback", result: "ignore-callback", replayInput: false, replayLaunch: false },
    { observation: "same-address-different-core-or-process", result: "require-rebinding-and-reconcile-original-task", replayInput: false, replayLaunch: false },
    { observation: "verified-original-process-finished", result: "show-exited-and-reconcile-original-task", replayInput: false, replayLaunch: false },
  ],
} as const;
