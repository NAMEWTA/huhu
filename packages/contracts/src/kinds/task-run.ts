import { z } from "zod";
import { HuhuHeaderSchema, IsoTime, RunState, dateLike } from "./common.js";

export const TaskRunAttemptSchema = z.number().int().min(1);

export const TaskRunFrontmatterSchema = z.object({
  huhu: HuhuHeaderSchema("task-run"),
  taskId: z.string(),
  ruleId: z.string(),
  processingKey: z.string(),
  attempt: TaskRunAttemptSchema,
  /** 问答续跑的轮次：每答完一批问题加一轮（同一个 task-run，attempt 不变）。 */
  round: z.number().int().min(1).default(1),
  state: RunState,
  provider: z.string(),
  model: z.string().nullable().default(null),
  effort: z.string().nullable().default(null),
  fast: z.boolean().default(false),
  /** 本次运行的输入快照：整份任务文件的 SHA-256 与 `<comments>` 末条评论 id，方便事后复查这次运行看到了哪些内容。 */
  snapshotSha256: z.string().nullable().default(null),
  lastCommentId: z.string().nullable().default(null),
  spaceId: z.string(),
  cwd: z.string(),
  machineId: z.string(),
  nativeSessionId: z.string().nullable().default(null),
  startedAt: dateLike(IsoTime).nullable().default(null),
  finishedAt: dateLike(IsoTime).nullable().default(null),
  exitCode: z.number().int().nullable().default(null),
  questions: z
    .array(
      z.object({
        id: z.string(),
        text: z.string(),
        options: z.array(z.string()).default([]),
        answer: z.string().nullable().default(null),
        answeredAt: dateLike(IsoTime).nullable().default(null),
      }),
    )
    .default([]),
});
export type TaskRunFrontmatter = z.infer<typeof TaskRunFrontmatterSchema>;
