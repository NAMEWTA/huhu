import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { SshAuthenticationPrompt } from "../shared/trust.js";
import type { SshManager } from "./manager.js";

export const SshAuthenticationAnswerFields = {
  answers: z
    .array(
      z
        .string()
        .max(4096)
        .refine((value) => !value.includes("\0")),
    )
    .max(32)
    .nullable(),
  cancel: z.literal(true).optional(),
};

export const sshAuthenticationDescriptor = defineCapabilityDescriptor({
  plugin: "ssh",
  name: "ssh.authentication.answer",
  title: "回答 SSH 交互认证",
  description:
    "向工作台尝试的指定跳点提交一轮认证回答，或取消该尝试。外部连接使用 ssh.auth.keyboardInteractive.respond。",
  scope: "execute",
  risk: "normal",
  idempotency: "handler",
  exposable: false,
  defaultExposed: false,
  input: SshAuthenticationPrompt.pick({ attemptId: true, hop: true, promptId: true }).extend(
    SshAuthenticationAnswerFields,
  ),
  output: z.strictObject({ applied: z.boolean() }),
});

export function registerSshAuthentication(api: HuhuApi, manager: SshManager): void {
  api.defineCapability(
    bindCapability(sshAuthenticationDescriptor, ({ caller, signal }, { attemptId, hop, promptId, answers, cancel }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied(sshAuthenticationDescriptor.name);
      if (caller !== "desktop" && manager.isQuickAttempt(attemptId)) throw errors.permissionDenied("临时 SSH 连接");
      signal.throwIfAborted();
      return { applied: manager.decideAuthentication(attemptId, hop, promptId, answers, cancel) };
    }),
  );
}
