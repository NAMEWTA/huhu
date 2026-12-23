import { expect, type Page } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { call } from "./session-slow-bridge.js";

// Wiki 发布先于调度回执。下一次构建要等同一次发生完成，不能借用上次成功记录。
export async function waitForWikiBuild(
  page: Page,
  sources: number,
  target?: { occurrenceId: string } | { after: string },
) {
  await expect
    .poll(
      async () => {
        const { latestAttempt, lastSuccessful } = await call<KnowledgeCapabilityOutput<"wiki.status">>(
          page,
          "wiki.status",
          {},
        );
        if (!latestAttempt || latestAttempt.occurrenceId !== lastSuccessful?.occurrenceId)
          return { latestAttempt, lastSuccessful };
        const { occurrenceId } = latestAttempt;
        if (target && ("after" in target ? occurrenceId === target.after : occurrenceId !== target.occurrenceId))
          return { occurrenceId };
        const job = await call<KnowledgeCapabilityOutput<"knowledge.jobs.read">>(page, "knowledge.jobs.read", {
          jobId: occurrenceId,
        });
        return { latestAttempt, lastSuccessful, job };
      },
      { timeout: 48_000 },
    )
    .toMatchObject({
      latestAttempt: { state: "success" },
      lastSuccessful: { state: "success", manifest: { expected: sources, processed: sources, failed: 0, skipped: 0 } },
      job: { stage: "compile", state: "committed" },
    });
}
