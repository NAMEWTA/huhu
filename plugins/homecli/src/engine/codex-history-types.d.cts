// Existing serialized stageCodexHistory/prepareCodexHistory contract. The
// standalone helper still performs its actual runtime source/receipt checks.
export type HistoryLaunchConfig = {
  command: string;
  commandTarget?: string | undefined;
  helper: string;
  node: string;
  argv: string[];
  file: string;
  profile: string;
  cwd: string;
  nativeId: string;
  mode: "resume" | "fork";
  commandStamp: string;
  helperStamp: string;
  fileStamp: string;
  attempt: string;
  secret: string;
};

export type HistoryInvocation = {
  command: string;
  argv: string[];
  env: NodeJS.ProcessEnv;
  windowsVerbatimArguments: boolean;
};

// Only the three existing requests. Responses remain unknown until the
// helper's actual current-request and history-source checks consume them.
export type HistoryRequests = {
  initialize: {
    clientInfo: { name: string; version: string };
    capabilities: { experimentalApi: boolean };
  };
  "thread/read": { threadId: string; includeTurns: false };
  "thread/fork": {
    threadId: string;
    path: string;
    cwd: string;
    ephemeral: false;
    excludeTurns: true;
    deferGoalContinuation: true;
  };
};

export type PendingHistoryRequest = {
  resolve(value: unknown): void;
  reject(error: Error): void;
};
