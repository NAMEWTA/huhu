import { z } from "zod";

const bytes = z.int().nonnegative();
export const PackageByteProgressSchema = z
  .discriminatedUnion("phase", [
    z.strictObject({ phase: z.literal("compress"), processedBytes: bytes, totalBytes: z.null() }),
    z.strictObject({ phase: z.literal("unpack"), processedBytes: bytes, totalBytes: bytes }),
    z.strictObject({ phase: z.literal("checksum"), processedBytes: bytes, totalBytes: z.null() }),
    z.strictObject({ phase: z.literal("finalize") }),
  ])
  .refine((value) => value.phase !== "unpack" || value.processedBytes <= value.totalBytes);
export type PackageByteProgress = z.infer<typeof PackageByteProgressSchema>;

export const PackageProgressSnapshotSchema = z
  .strictObject({
    operationId: z.uuidv4(),
    kind: z.enum(["export", "import"]),
    sequence: z.int().positive(),
    progress: PackageByteProgressSchema,
  })
  .refine(({ kind, progress }) =>
    kind === "export" ? progress.phase !== "unpack" : progress.phase === "unpack" || progress.phase === "finalize",
  );
export type PackageProgressSnapshot = z.infer<typeof PackageProgressSnapshotSchema>;
