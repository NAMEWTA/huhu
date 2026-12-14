import { fieldValueProblem, VAULT_LIST_MAX_LIMIT, type ArchiveTypeDto, type VaultListOutput } from "@huhu/contracts";
import type { EngineClient } from "@huhu/workbench";

export type ArchiveTemplate = Pick<ArchiveTypeDto, "name" | "path" | "fields" | "encodingIssue">;

export function archiveValues(template: ArchiveTemplate, values: ReadonlyMap<string, string>) {
  const fields: Record<string, string | number> = {};
  for (const def of template.fields) {
    const value = values.get(def.name)?.trim();
    if (!value) continue;
    const issue = fieldValueProblem(def, value);
    if (issue) throw new Error(issue);
    if (def.type === "number" && !Number.isFinite(Number(value))) throw new Error("「" + def.name + "」需要有限数字");
    if (def.type === "date") {
      const date = new Date(value + "T00:00:00Z");
      if (Number.isNaN(date.getTime()) || !date.toISOString().startsWith(value)) throw new Error("请检查「" + def.name + "」的日期");
    }
    fields[def.name] = def.type === "number" ? Number(value) : value;
  }
  return fields;
}

/** archives.create otherwise sanitizes names and suffixes collisions. Check all siblings,
 * including non-record files, before a conversion can bind the source. */
export async function checkDestination(engine: Pick<EngineClient, "call">, template: ArchiveTemplate, name: string) {
  if (!name || /[\\/:*?"<>|]|^\.|\.$|\s{2}/.test(name) || [...name].length > 80 || [...name].some((c) => c.charCodeAt(0) < 32)) {
    throw new Error("档案名称限 80 个字符，不能含路径符号、连续空白或首尾点号。");
  }
  const dir = template.path.replace(/\/+$/, "");
  const key = name.normalize().toLowerCase();
  let cursor: string | undefined;
  do {
    const page: VaultListOutput = await engine.call<VaultListOutput>("vault.list", { dir, limit: VAULT_LIST_MAX_LIMIT, ...(cursor && { cursor }) });
    if (page.entries.some((entry) => entry.name.normalize().toLowerCase() === key)) throw new Error("该类型下已有同名档案或文件，请修改档案名称。");
    cursor = page.nextCursor;
  } while (cursor);
  const types = await engine.call<ArchiveTemplate[]>("archives.types.list", {});
  const live = types.find(({ path }) => path === template.path);
  if (!live || live.encodingIssue || live.fields.length !== template.fields.length ||
      live.fields.some((def, index) => def.type !== template.fields[index]?.type || def.name !== template.fields[index]?.name)) {
    throw new Error("档案类型或字段已变化，请重新读取类型并确认字段。");
  }
}
