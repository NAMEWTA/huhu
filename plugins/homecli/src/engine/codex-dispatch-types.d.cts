import type { ExecutionBinding } from "./dispatch-helper-protocol.cjs";

export type { ExecutionBinding };
export type RpcId = string | number;
export interface ChoiceOption {
  label: string;
  description: string;
  isOther?: unknown;
}
export interface Choice {
  id: string;
  header: string;
  question: string;
  options: ChoiceOption[];
}
export interface QuestionSource {
  kind: "question";
  threadId: string;
  turnId: string;
  itemId: string;
  rpcId: RpcId;
  questionId: string;
}
export interface FinalSource {
  kind: "result";
  threadId: string;
  turnId: string;
  itemId: string;
  rpcId?: never;
  questionId?: never;
}
export interface QuestionEntry {
  source: QuestionSource;
  question: Choice;
  defaultChoice: boolean;
}
export interface SubmittedAnswer {
  source: QuestionSource;
  fingerprint: string;
  result: { answers: Record<string, { answers: string[] }> };
  defaultChoice: boolean;
  consumed?: boolean;
  resolved?: boolean;
  accepted?: boolean;
}
export interface ReadOutput {
  itemId: string;
  pairedRaw: boolean;
  result: unknown;
}
export interface OutputEnvelope {
  threadId?: unknown;
  turnId?: unknown;
  item?: {
    id?: unknown;
    name?: unknown;
    type?: unknown;
    phase?: unknown;
    text?: unknown;
    call_id?: unknown;
    output?: unknown;
  } | null;
}
export type OutputReader = (
  method: string,
  packet: OutputEnvelope | null | undefined,
  threadId: string | undefined,
  turnId: string | undefined,
) => ReadOutput | null;
export interface QuestionEnvelope {
  threadId?: unknown;
  turnId?: unknown;
  itemId?: unknown;
  questions?: unknown;
  isBlocking?: unknown;
  autoResolutionMs?: unknown;
}

export interface ThreadView {
  id?: unknown;
  path?: unknown;
  cwd?: unknown;
  status?: { type?: unknown } | null;
}
export interface RpcReply {
  thread?: ThreadView | null;
  turn?: { id?: unknown } | null;
  sandbox?: {
    type?: unknown;
    networkAccess?: unknown;
    excludeTmpdirEnvVar?: unknown;
    excludeSlashTmp?: unknown;
    writableRoots?: readonly unknown[] | null;
  } | null;
  data?:
    | readonly ({
        name?: unknown;
        enabled?: unknown;
        stage?: unknown;
        defaultEnabled?: unknown;
      } | null)[]
    | null;
  model?: unknown;
  approvalPolicy?: unknown;
  reasoningEffort?: unknown;
  nextCursor?: unknown;
}
export type ReplyCallback = (
  result: RpcReply | null | undefined,
  error?: { code?: unknown; message?: unknown } | null,
) => void;
export interface NativeNotice extends OutputEnvelope {
  requestId?: unknown;
  turn?: {
    id?: unknown;
    status?: unknown;
    items?: unknown;
    error?: { codexErrorInfo?: unknown; message?: unknown } | null;
  } | null;
}
export interface Completion {
  status: "completed" | "failed" | "interrupted";
  error: { message: string; code: string | undefined } | undefined;
}
