import { KNOWLEDGE_ROOTS } from "../knowledge.js";
import type { z } from "zod";
import { CaptureFrontmatterSchema, CommentFrontmatterSchema } from "./capture.js";
import type { KindName } from "./common.js";
import { MemoryFrontmatterSchema, WikiFrontmatterSchema } from "./knowledge.js";
import { TASK_SCHEMA_VERSION, TaskFrontmatterSchema } from "./task.js";
import { TaskRunFrontmatterSchema } from "./task-run.js";

export * from "./capture.js";
export * from "./common.js";
export * from "./knowledge.js";
export * from "./task.js";
export * from "./task-run.js";

export interface KindSpec {
  dir: string;
  plugin: string;
  /** 当前代码支持的 schema 版本；文件版本更高则只读。 */
  currentSchema: number;
  schema: z.ZodType;
  /** 文件名前缀字段（标题类字段），文件名规则 `<标题>--<id>.md`。 */
  titleField: string;
  nested?: true;
}

/** 各 kind 的目录、所属插件与模式；data-model.md §4 的唯一实现。 */
export const KINDS: Readonly<Record<KindName, KindSpec>> = {
  task: { dir: ".huhu/tasks/items", plugin: "tasks", currentSchema: TASK_SCHEMA_VERSION, schema: TaskFrontmatterSchema, titleField: "title" },
  "task-run": { dir: ".huhu/automations/task-runs", plugin: "automations", currentSchema: 1, schema: TaskRunFrontmatterSchema, titleField: "taskId" },
  capture: { dir: ".huhu/inbox/captures", plugin: "inbox", currentSchema: 1, schema: CaptureFrontmatterSchema, titleField: "title" },
  comment: { dir: ".huhu/notes/comments", plugin: "notes", currentSchema: 1, schema: CommentFrontmatterSchema, titleField: "documentId" },
  memory: { dir: KNOWLEDGE_ROOTS.wiki, plugin: "notes", currentSchema: 1, schema: MemoryFrontmatterSchema, titleField: "title", nested: true },
  wiki: { dir: KNOWLEDGE_ROOTS.wiki, plugin: "notes", currentSchema: 1, schema: WikiFrontmatterSchema, titleField: "title", nested: true },
};
