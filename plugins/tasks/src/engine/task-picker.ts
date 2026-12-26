import { createHash } from "node:crypto";
import {
  errors,
  HuhuError,
  isWorkbenchCaller,
  stablePrincipal,
  TaskChoiceSchema,
  TaskPickerInputSchema,
  TaskPickerPageSchema,
  type TaskChoice,
  type Caller,
} from "@huhu/contracts";
import { defineCapabilityDescriptor, type CapabilityContext } from "@huhu/kernel";
import { directoryInstance, type Entity } from "@huhu/vault";
import { z } from "zod";

export const taskPickerDescriptor = defineCapabilityDescriptor({
  name: "tasks.picker",
  plugin: "tasks",
  title: "选择任务",
  description: "按标题分页读取当前工作台可见任务的简要选择项。",
  scope: "read",
  risk: "normal",
  exposable: false,
  defaultExposed: false,
  input: TaskPickerInputSchema,
  output: TaskPickerPageSchema,
});
type CallerAccess = Pick<
  CapabilityContext,
  "caller" | "subject" | "delegatedBy" | "signal" | "assertCapabilityCurrent"
>;
type Scope = { vaultId: string; root: string; readOnly: boolean };
type Row = TaskChoice & { sortTitle: string };
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const cursorSchema = z.tuple([
  z.string().regex(/^[a-f0-9]{64}$/),
  z.string().regex(/^[a-f0-9]{64}$/),
  z.string(),
  z.string(),
]);
const compare = (a: string, b: string) => (a < b ? -1 : Number(a > b));
const compareKey = (a: { sortTitle: string; id: string }, b: { sortTitle: string; id: string }) =>
  compare(a.sortTitle, b.sortTitle) || compare(a.id, b.id);

/** The SemanticRepository is file-backed, with no SQL page index. Scan the
 * same current semantic entities as tasks.list (no complete TaskDto, graph,
 * comments, references or run history projection), retain at most limit+1
 * lightweight matching choices, and reject a changed result-set cursor. */
export class TaskPicker {
  constructor(
    private readonly entities: () => Entity[],
    private readonly scope: Scope,
  ) {}

  page(caller: CallerAccess, raw: unknown) {
    const fence = () => {
      caller.signal.throwIfAborted();
      caller.assertCapabilityCurrent?.();
    };
    fence();
    if (!isWorkbenchCaller(caller.caller) || caller.delegatedBy || (caller.caller !== "desktop" && !caller.subject))
      throw errors.permissionDenied("选择工作台任务");
    const { query: rawQuery, limit, cursor, reminderOnly = false } = TaskPickerInputSchema.parse(raw);
    const query = rawQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const instance = directoryInstance(this.scope.root);
    const scopeKey = digest([
      this.scope.vaultId,
      this.scope.root,
      instance,
      stablePrincipal(caller.caller as Caller, caller.subject ?? ""),
      query,
      reminderOnly,
      limit,
    ]);
    let bound: { revision: string; id: string; sortTitle: string } | undefined;
    if (cursor) {
      try {
        const [scope, revision, sortTitle, id] = cursorSchema.parse(
          JSON.parse(Buffer.from(cursor, "base64url").toString()),
        );
        if (scope !== scopeKey) throw new Error("Picker cursor scope changed");
        bound = { revision, sortTitle, id };
      } catch {
        throw errors.invalidInput("任务选择游标无效");
      }
    }
    const revisionHash = createHash("sha256");
    const candidates: Row[] = [];
    for (const entity of this.entities()) {
      fence();
      const result = TaskChoiceSchema.safeParse({
        id: entity.id,
        title: entity.data["title"],
        status: entity.data["status"],
        readOnly: entity.readOnly || this.scope.readOnly,
      });
      if (!result.success) continue;
      const choice = result.data;
      if (reminderOnly && (choice.readOnly || choice.status !== "open")) continue;
      const sortTitle = choice.title.toLowerCase();
      if (query.some((term) => !sortTitle.includes(term))) continue;
      revisionHash.update(JSON.stringify([choice.id, choice.title, choice.status, choice.readOnly]));
      revisionHash.update("\n");
      const row = { ...choice, sortTitle };
      if (bound && compareKey(row, bound) <= 0) continue;
      // Binary insertion on the bounded retained page; no all-result sort.
      let low = 0,
        high = candidates.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (compareKey(candidates[mid]!, row) < 0) low = mid + 1;
        else high = mid;
      }
      if (low > limit) continue;
      candidates.splice(low, 0, row);
      if (candidates.length > limit + 1) candidates.pop();
    }
    fence();
    const revision = revisionHash.digest("hex");
    if (bound && bound.revision !== revision)
      throw new HuhuError("VERSION_CONFLICT", "任务列表已变化，请返回第一页", {
        details: { reason: "task-picker-changed" },
      });
    const page = candidates.slice(0, limit);
    const last = page.at(-1);
    return {
      choices: page.map(({ sortTitle: _sortTitle, ...choice }) => choice),
      nextCursor:
        candidates.length > limit && last
          ? Buffer.from(JSON.stringify([scopeKey, revision, last.sortTitle, last.id])).toString("base64url")
          : null,
    };
  }
}
