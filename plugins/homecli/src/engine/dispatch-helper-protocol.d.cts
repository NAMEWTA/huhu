import type { ExecutionBinding } from "@huhu/contracts/execution-receipt/engine";
import type { NativeAnswer } from "./native-answer.js";
import type { NativeStop } from "./native-stop.js";

export type { ExecutionBinding };

// These types describe the existing engine's calls. The standalone helpers
// validate all on-wire input at runtime; a type is never a transport check.
export type SubmitCommand = {
  execution: ExecutionBinding;
  input: string;
  resultMode?: "allow_no_update" | undefined;
};
export type AnswerCommand =
  | (NativeAnswer & { operation: "answer.inspect" })
  | (NativeAnswer & { operation: "answer.submit" });
export type StopCommand =
  | (NativeStop & { operation: "stop.inspect" })
  | (NativeStop & { operation: "stop.submit" });
