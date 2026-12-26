import type { ExecutionReceipt } from "@huhu/contracts";
import type { AnswerCommand, ExecutionBinding, StopCommand, SubmitCommand } from "./dispatch-helper-protocol.cjs";

// Pi is an optional external executable. These declarations describe its
// existing extension and RPC boundary; JSON parsing is not runtime validation.
export interface PiChoiceExtension {
  registerTool(tool: {
    name: string;
    label: string;
    description: string;
    parameters: object;
    executionMode: "sequential";
    execute(
      id: string,
      choice: { question: string; options: string[] },
      signal: AbortSignal | undefined,
      update: unknown,
      context: PiChoiceContext,
    ): Promise<{ content: { type: "text"; text: string }[]; details: object }>;
  }): void;
  on(event: "session_start", handler: (event: unknown, context: PiChoiceContext) => void): void;
  getActiveTools(): string[];
}

interface PiChoiceContext {
  ui: {
    select(
      question: string,
      options: string[],
      optionsForUi: { signal: AbortSignal | undefined },
    ): Promise<string | null | undefined>;
    notify(text: string): void;
  };
}

// The engine writes this shape after PiDispatch.start checks its Plan/Identity.
export interface PiLaunch {
  vaultId: string;
  machineId: string;
  sessionId: string;
  coreId: string;
  attempt: string;
  secret: string;
  sessionDir: string;
  plan: {
    node: string;
    helper: string;
    command: string;
    executable: string;
    args: string[];
    home: string;
    sessions: string;
    model?: string;
    effort?: string;
    binarySha256: string;
    helperSha256: string;
    files: [string, string | null][];
    settingsHash: string;
  };
}

export type PiStatePhase = "startup" | "before" | "after";

interface PiPart {
  type?: string;
  text?: unknown;
}

export interface PiMessage {
  role?: string;
  content?: string | PiPart[];
  timestamp?: number;
  stopReason?: string;
}

export interface PiRpcEvent {
  type?: string;
  sessionId?: string;
  requestId?: string;
  id?: string;
  command?: string;
  success?: boolean;
  data?: {
    sessionId?: string;
    disposition?: string;
    isStreaming?: boolean;
    isCompacting?: boolean;
    pendingMessageCount?: number;
    model?: { id?: string; provider?: string } | null;
    thinkingLevel?: string;
  };
  method?: string;
  title?: string;
  options?: unknown;
  timeout?: unknown;
  isSecret?: unknown;
  password?: unknown;
  message?: PiMessage | string | null;
  args?: { question?: unknown; options?: unknown } | null;
  toolCallId?: string;
  toolName?: string;
  result?: { content?: PiPart[] } | null;
  isError?: boolean;
  aborted?: boolean;
}

export type PiQuestionPayload = Extract<
  Extract<ExecutionReceipt, { kind: "question" }>["payload"],
  { mode: "native_deferred" }
>;

interface PiQuestion {
  rpcId: string;
  payload: PiQuestionPayload;
  key: string;
  fingerprint?: string;
  answer?: string;
}

// The object exists only from submit until finish. Optional fields are added
// and cleared by the original native acknowledgements; input is deleted on send.
export interface PiRun {
  execution: ExecutionBinding;
  input?: string;
  inputSha256: string;
  promptId: string;
  resultMode?: "allow_no_update" | undefined;
  sent?: boolean;
  started?: boolean;
  agent?: boolean;
  turn?: boolean;
  turnId?: string;
  call?: PiRpcEvent | undefined;
  question?: PiQuestion | undefined;
  stopping?: string;
  settled?: boolean;
  aborted?: boolean;
  last?: PiMessage;
}

export interface PiCompletion {
  threadId: string | undefined;
  turnId: string | undefined;
  status: "completed" | "interrupted" | "failed";
  message?: string;
  withoutFinal?: boolean;
}

type PiSubmitFrame = SubmitCommand & { operation?: undefined };
export interface PiControlEnvelope {
  mac?: unknown;
  data?: PiSubmitFrame | AnswerCommand | StopCommand | null;
}
