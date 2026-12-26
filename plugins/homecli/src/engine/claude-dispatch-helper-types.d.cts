import type { ControlledIdentity } from "./controlled-provider.js";
import type { AnswerCommand, ExecutionBinding, StopCommand, SubmitCommand } from "./dispatch-helper-protocol.cjs";

// Existing serialized values from this provider's strict Launch/Configuration
// schemas in claude-dispatch.ts. This declaration is not a runtime decoder.
export type LaunchEnvelope = {
  data: {
    identity: ControlledIdentity;
    threadId: string;
    plan: {
      command: string;
      node: string;
      helper: string;
      args: string[];
      home: string;
      config: string;
      runs: string;
      directories: string;
      model?: string | undefined;
      effort?: string | undefined;
      fast: boolean;
      binaryStamp: string;
      helperStamp: string;
      nodeStamp: string;
      settingsStamp: string;
      binarySha256: string;
      nativeChoiceBridge: true;
    };
  };
  mac: unknown;
};

// The engine's existing three request variants. Authentication, validation,
// session association and outcomes remain the helper's runtime responsibility.
export type WireCommand = (SubmitCommand & { operation?: undefined }) | AnswerCommand | StopCommand;
export type CommandEnvelope = { data?: WireCommand | undefined; mac?: unknown } | null;

// Only the SDK fields this helper already consumes. The optional properties
// describe possibly absent metadata; unknown is used where the existing code
// checks or merely serializes a value. This is not a new transport validator.
export type FrameAssociation = {
  session_id?: string | undefined;
  parent_tool_use_id?: string | null | undefined;
  parent_message_id?: string | null | undefined;
  parentUuid?: string | null | undefined;
  parent_uuid?: string | null | undefined;
};

export type ToolQuestion = {
  id?: string | undefined;
  question?: unknown;
  multiSelect?: unknown;
  options?: { label?: unknown }[] | undefined;
};
export type ToolInput = {
  file_path?: unknown;
  questions?: ToolQuestion[] | undefined;
  answers?: Record<string, unknown> | undefined;
  [name: string]: unknown;
};
export type ContentBlock = {
  type?: string | undefined;
  id?: unknown;
  name?: unknown;
  text?: unknown;
  input?: ToolInput | undefined;
  tool_use_id?: string | undefined;
  content?: unknown;
  is_error?: unknown;
};
export type ToolUse = ContentBlock & { type: "tool_use"; id: string; name: string };
export type Message = {
  role?: string | undefined;
  id?: string | undefined;
  content?: string | ContentBlock[] | undefined;
};
export type AssistantReference = FrameAssociation & { uuid?: string | undefined; message?: Message | undefined };
export type Request = FrameAssociation & {
  subtype?: string | undefined;
  tool_use_id?: string | undefined;
  tool_name?: string | undefined;
  input?: unknown;
  assistant_message?: AssistantReference | undefined;
  question_id?: string | undefined;
};
export type EventFrame = FrameAssociation & {
  type?: string | undefined;
  uuid?: string | undefined;
  message?: Message | undefined;
  error?: unknown;
  terminal_reason?: string | undefined;
  subtype?: string | undefined;
  is_error?: unknown;
  result?: unknown;
  request_id?: string | undefined;
  request?: Request | undefined;
  response?: { request_id?: string | undefined; subtype?: string | undefined } | undefined;
};

export type Prompt = { text: string; options: string[]; stamp?: string | undefined };
export type ToolSource = { tool: ToolUse; ids: string[]; requested?: boolean | undefined };
export type DeferredQuestion = {
  rpc: string;
  file: string;
  tool: ToolUse;
  nativeRequestId: string;
  requestId: string;
  prompt: Prompt;
  response?: { fingerprint: string; deny: boolean; answer: string } | undefined;
};
export type ActiveTurn = {
  id: string;
  execution: ExecutionBinding;
  inputSha256: string;
  resultMode: "allow_no_update" | undefined;
  scope: string;
  echo: boolean;
  accepted: boolean;
  tools: Map<string, ToolSource>;
  parents: Set<string>;
  questions: Map<string, DeferredQuestion>;
  stop?: string | undefined;
};
