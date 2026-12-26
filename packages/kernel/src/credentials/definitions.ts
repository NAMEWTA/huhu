import { lstatSync } from "node:fs";
import type { Vault } from "@huhu/vault";
import { z } from "zod";
import { CredentialError } from "./protection.js";
import { generation, identityHash, purpose, readJson } from "./versions.js";

export const entityIdSchema = z.string().min(1);
export interface Definition<T> {
  entityId: string;
  revision: string;
  definition: T;
  configured: string[];
}

export function parse<T>(schema: z.ZodType<T>, input: unknown, code: "invalid-input" | "corrupt"): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new CredentialError(code);
  return result.data;
}

export function assertUnique(values: readonly string[], code: "invalid-input" | "corrupt"): void {
  if (new Set(values).size !== values.length) throw new CredentialError(code);
}

export const definitionFile = (pluginId: string) => `.huhu/module-credentials/${identityHash(pluginId)}.json`;
export type DefinitionFiles = Pick<Vault["files"], "abs" | "read">;

export function loadDefinitions<T>(
  files: DefinitionFiles,
  path: string,
  definition: z.ZodType<T>,
  onBytes?: (bytes: Buffer) => void,
): { entries: Definition<T>[]; version: string | null } {
  const stats = lstatSync(files.abs(path), { throwIfNoEntry: false });
  if (stats && !stats.isFile()) throw new CredentialError("corrupt");
  const file = files.read(path);
  if (file === null) return { entries: [], version: null };
  const entries = parseDefinitions(file.bytes, definition);
  onBytes?.(file.bytes);
  return { entries, version: file.version };
}

export function parseDefinitions<T>(bytes: Buffer, definition: z.ZodType<T>): Definition<T>[] {
  const schema = z.strictObject({
    format: z.literal(1),
    entries: z.array(
      z.strictObject({ entityId: entityIdSchema, revision: generation, definition, configured: z.array(purpose) }),
    ),
  });
  const { entries } = parse(schema, readJson(bytes), "corrupt");
  assertUnique(
    entries.map((entry) => entry.entityId),
    "corrupt",
  );
  assertUnique(
    entries.map((entry) => entry.revision),
    "corrupt",
  );
  for (const entry of entries) assertUnique(entry.configured, "corrupt");
  return entries;
}
