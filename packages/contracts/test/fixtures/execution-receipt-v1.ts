import type {
  ExecutionBinding,
  ExecutionReceipt,
  ExecutionReceiptAck,
  ExecutionReceiptIdentity,
  TasksReceiptConsumption,
} from "../../src/index.js";

export const execution = {
  vaultId: "vault-fixture-1",
  taskId: "task-fixture-1",
  runId: "run-fixture-1",
  attempt: 2,
  dispatchId: "dispatch-fixture-1",
  sessionBinding: {
    machineId: "machine-fixture-1",
    sessionId: "session-fixture-1",
    coreId: "core-fixture-1",
    coreAddress: "t7",
    processGeneration: "process-fixture-2",
    provider: "codex",
    nativeSessionId: "native-fixture-1",
  },
} satisfies ExecutionBinding;

function fixture<T extends ExecutionReceipt>(receipt: T, payloadSha256: string) {
  const identity: ExecutionReceiptIdentity = { version: 1, receiptId: receipt.receiptId, execution, payloadSha256 };
  return {
    receipt,
    identity,
    agentAck: { stage: "agent_received", receipt: identity } satisfies ExecutionReceiptAck,
    tasksAck: { stage: "tasks_consumed", receipt: identity } satisfies ExecutionReceiptAck,
    consumption: {
      execution,
      delivery: {
        receipt: identity,
        deliveryId: `delivery-${receipt.receiptId}`,
        messageId: `message-${receipt.receiptId}`,
      },
    } satisfies TasksReceiptConsumption,
  };
}

export const result = fixture(
  {
    version: 1,
    receiptId: "receipt-result-1",
    execution,
    kind: "result",
    payload: { message: "Synthetic task complete." },
  },
  "61947ed56f86f77ea8ea71c74705c0955e0e124461ad07b0a32f4f67b7d7d9f7",
);

export const question = fixture(
  {
    version: 1,
    receiptId: "receipt-question-1",
    execution,
    kind: "question",
    payload: {
      mode: "normal",
      requestId: "request-fixture-1",
      requestVersion: 1,
      text: "Which option should be used?",
      options: ["Keep", "Replace"],
    },
  },
  "7c06ea5b0d80ae627b5f88edb793edb6e7bbcfbea43886efe5461a07427bd3da",
);

export const nativeQuestion = fixture(
  {
    version: 1,
    receiptId: "receipt-native-question-1",
    execution,
    kind: "question",
    payload: {
      mode: "native_deferred",
      requestId: "request-fixture-2",
      requestVersion: 2,
      text: "Continue this turn?",
      options: [],
      nativeRequestId: "native-request-fixture-1",
    },
  },
  "c0142f20a745fa97231ce252b642852203dad2f8d8dc0a65d88dcfce397ff7b1",
);

export const questionSchemaCases = [
  { name: "native deferred with its native session", receipt: nativeQuestion.receipt, valid: true },
  {
    name: "native deferred without a native session",
    receipt: {
      ...nativeQuestion.receipt,
      execution: { ...execution, sessionBinding: { ...execution.sessionBinding, nativeSessionId: null } },
    },
    valid: false,
  },
  {
    name: "normal question without a native session",
    receipt: {
      ...question.receipt,
      execution: { ...execution, sessionBinding: { ...execution.sessionBinding, nativeSessionId: null } },
    },
    valid: true,
  },
];

export const invalidCommentMessageIds = [
  ["LF", "message-fixture\nreview"],
  ["CR", "message-fixture\rreview"],
  ["trailing CRLF", "message-fixture\r\n"],
  ["quote", 'message-fixture"review'],
  ["attribute boundary", 'message-fixture" source="external'],
] as const;

export const utf8CommentMessageIds = [
  {
    name: "stable ASCII ID",
    messageId: result.consumption.delivery.messageId,
    readbackId: result.consumption.delivery.messageId,
  },
  {
    name: "BMP and supplementary characters",
    messageId: "message-fixture:&quot; 原样 \u{1f680}\u{20000}",
    readbackId: "message-fixture:&quot; 原样 \u{1f680}\u{20000}",
  },
  { name: "literal replacement character", messageId: "message-fixture\ufffd", readbackId: "message-fixture\ufffd" },
  { name: "isolated high surrogate", messageId: "message-fixture\ud800", readbackId: "message-fixture\ufffd" },
  { name: "isolated low surrogate", messageId: "message-fixture\udfff", readbackId: "message-fixture\ufffd" },
  {
    name: "reversed surrogate pair",
    messageId: "message-fixture\udc00\ud800",
    readbackId: "message-fixture\ufffd\ufffd",
  },
];
