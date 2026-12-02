import { z } from "zod";

export const TaskFolderIdSchema = z.string().min(1);
export const TaskOrderSchema = z.number().int().nonnegative();
export const TaskFolderNameSchema = z
  .string()
  .trim()
  .min(1, "请输入分类名称")
  .regex(/^[^/\\]+$/, "分类名称不能含路径分隔符");
const Look = { color: z.string().nullable(), icon: z.string().nullable() };

export const TaskFolderSchema = z.strictObject({
  id: TaskFolderIdSchema,
  parentId: TaskFolderIdSchema.nullable(),
  name: TaskFolderNameSchema,
  order: TaskOrderSchema,
  ...Look,
  version: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type TaskFolder = z.infer<typeof TaskFolderSchema>;

const Counts = { openCount: z.int().nonnegative(), directOpenCount: z.int().nonnegative() };
export const TaskFolderTreeSchema = z.strictObject({
  treeVersion: z.string().nullable(),
  root: z.strictObject({ id: z.null(), ...Counts }),
  folders: z.array(TaskFolderSchema.extend({ path: z.array(z.string()), ...Counts })),
});
export type TaskFolderTree = z.infer<typeof TaskFolderTreeSchema>;

const TreeVersion = { expectedTreeVersion: z.string().nullable().optional() };
const Placement = z.union([z.strictObject({ order: TaskOrderSchema }), z.strictObject({ beforeId: TaskFolderIdSchema.nullable() })]);
export const CreateTaskFolderSchema = z.strictObject({
  ...TreeVersion,
  parentId: TaskFolderIdSchema.nullable(),
  name: TaskFolderNameSchema,
  color: Look.color.optional(),
  icon: Look.icon.optional(),
  placement: Placement.optional(),
});
const Versioned = { id: TaskFolderIdSchema, expectedVersion: z.string().min(1), ...TreeVersion };
export const UpdateTaskFolderSchema = z.strictObject({
  ...Versioned,
  patch: z.strictObject({ name: TaskFolderNameSchema.optional(), color: Look.color.optional(), icon: Look.icon.optional(), placement: Placement.optional() }),
});
export const MoveTaskFolderSchema = z.strictObject({
  ...Versioned,
  parentId: TaskFolderIdSchema.nullable(),
  placement: Placement.optional(),
});
export const TaskFolderWriteResultSchema = z.strictObject({ folder: TaskFolderSchema, treeVersion: z.string() });
export type TaskFolderWriteResult = z.infer<typeof TaskFolderWriteResultSchema>;
