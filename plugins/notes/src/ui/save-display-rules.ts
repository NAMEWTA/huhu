import { DisplayRulePreferences, type DisplayRuleWrite } from "@huhu/contracts";
import { queryKey, type useEngine, type useQueryClient } from "@huhu/workbench";

/** A completed write still belongs to the caller that sent it. Recheck both
 * ownership and the exact cached version after cancelling a pending read. */
export async function saveDisplayRules(
  engine: ReturnType<typeof useEngine>,
  queries: ReturnType<typeof useQueryClient>,
  input: DisplayRuleWrite,
  active: () => boolean,
) {
  if (!active()) throw new Error("显示规则不可写或已变化，请重新读取后重试。");
  const result = DisplayRulePreferences.parse(await engine.call("notes.hidden.set", input, { write: true }));
  if (!active()) return result;
  const key = queryKey(engine.vaultId, "notes.hidden.get", {});
  const current = () => queries.getQueryData<DisplayRulePreferences>(key)?.version === input.expectedVersion;
  if (current()) await queries.cancelQueries({ queryKey: key, exact: true });
  if (!active()) return result;
  if (current()) queries.setQueryData(key, result);
  void queries.invalidateQueries({ queryKey: key, exact: true });
  return result;
}
