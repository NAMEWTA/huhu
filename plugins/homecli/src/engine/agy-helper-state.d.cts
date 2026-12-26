// Compile-time views for the standalone AGY helper. Nothing is loaded at
// runtime; the existing producer contracts and on-wire checks remain authoritative.
import type { AnswerCommand, ExecutionBinding, StopCommand, SubmitCommand } from "./dispatch-helper-protocol.cjs";

export interface AgyLaunchFile {
  vaultId: string;
  machineId: string;
  sessionId: string;
  coreId: string;
  attempt: string;
  secret: string;
  mac: string;
  plan: {
    node: string;
    command: string;
    helper: string;
    home: string;
    args: string[];
    model?: string | undefined;
    effort?: string | undefined;
    binaryStamp: string;
    helperStamp: string;
    nodeStamp: string;
    settingsStamp: string;
    homeStamp: string;
    binarySha256: string;
    helperSha256: string;
    nativeChoiceBridge: boolean;
  };
}

export interface AgyQuestion {
  id: string;
  // The existing runtime validation requires every option to be a string.
  // Keep the wire array's values unknown until that check.
  options: readonly unknown[];
  nativeRequestId: string;
  requestId: string;
  fingerprint?: string | undefined;
  answer?: string | undefined;
  replyId?: string | undefined;
}

export interface AgyRun {
  execution: ExecutionBinding;
  inputSha256: string;
  input: string;
  clientId: string;
  resultMode: "allow_no_update" | undefined;
  questions: Set<string>;
  accepted: boolean;
  response: string;
  turnId?: string | undefined;
  userStep?: number | undefined;
  responseStep?: number | undefined;
  question?: AgyQuestion | undefined;
  stop?: string | undefined;
}

export interface AgyCompletion {
  threadId: string | undefined;
  turnId: string | undefined;
  status?: "completed" | "failed" | "interrupted" | undefined;
  message?: string | undefined;
  noUpdate?: boolean | undefined;
  stop?: string | undefined;
}

export type AgyControlCommand = (SubmitCommand & { operation?: undefined }) | AnswerCommand | StopCommand;
export interface AgyControlEnvelope {
  data?: AgyControlCommand | null | undefined;
  mac?: unknown;
}

export interface ConversationFields {
  conversation_id?: unknown;
  session_id?: unknown;
}

// Provider observations may be absent or invalid; keep scalar values unknown
// until the existing validation identifies the actual correlated event.
export interface AgyTurnFrame extends ConversationFields {
  turn_id?: unknown;
  step_index?: unknown;
  step_type?: unknown;
  state?: unknown;
  client_message_id?: unknown;
  text_delta?: unknown;
  subtype?: unknown;
  request_id?: unknown;
  question?: unknown;
  options?: unknown;
  reply_id?: unknown;
  status?: unknown;
  answer?: unknown;
  num_turns?: unknown;
  response?: unknown;
}

export interface AgyStreamFrame extends ConversationFields {
  event?: unknown;
  turn_id?: unknown;
  init?:
    | {
        cwd?: unknown;
        permission_mode?: unknown;
        capabilities?:
          | {
              correlated_turns?: unknown;
              deferred_choice?: unknown;
              cancel_turn?: unknown;
              terminal_result?: unknown;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
  request?: AgyTurnFrame | null | undefined;
  response?: AgyTurnFrame | null | undefined;
  result?: AgyTurnFrame | null | undefined;
  step_update?: AgyTurnFrame | null | undefined;
}

export type AcpPending = "initialize" | "new" | "model" | null;
export interface AcpResult {
  protocolVersion?: unknown;
  agentCapabilities?: unknown;
  sessionId?: unknown;
  models?:
    | {
        currentModelId?: unknown;
        availableModels?: readonly { modelId?: unknown }[] | null | undefined;
      }
    | null
    | undefined;
  stopReason?: unknown;
}
export interface AcpFrame {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?:
    | {
        sessionId?: unknown;
        update?:
          | {
              sessionUpdate?: unknown;
              content?: { type?: unknown; text?: unknown } | null | undefined;
            }
          | null
          | undefined;
      }
    | null
    | undefined;
  error?: { code?: unknown } | null | undefined;
  result?: AcpResult | null | undefined;
}

export type AgyIncomingFrame = AgyStreamFrame & AcpFrame;
