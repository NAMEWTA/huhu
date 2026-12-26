import {
  DOMAIN_AUTOMATION_ACTIONS,
  type OwnedOccurrenceFilter,
  type OwnedAutomationOccurrence,
  KNOWLEDGE_CAPABILITY_CONTRACTS as contracts,
  errors,
  type KnowledgeCapabilityInput,
} from "@huhu/contracts";
import { scopeMatches } from "./memory.js";
import { run } from "./job-capabilities.js";

const wikiAction = DOMAIN_AUTOMATION_ACTIONS.wiki;

export function selectKnowledgeJobs(
  input: KnowledgeCapabilityInput<"knowledge.jobs.list">,
  history: (filter?: OwnedOccurrenceFilter) => OwnedAutomationOccurrence[],
) {
  if ("pairs" in input) {
    const requested = new Set(input.pairs.map((p) => JSON.stringify([p.planId, p.occurrenceId])));
    const page = history({ pairs: input.pairs }).filter(({ occurrence }) =>
      requested.delete(JSON.stringify([occurrence.plan.planId, occurrence.occurrenceId])),
    );
    return { page, more: false };
  }
  const rows = history(input.planId ? { planId: input.planId } : undefined).filter((row) => {
    const name = row.actionId === wikiAction ? "compile" : row.target.id;
    const requested = run.input.safeParse(row.params["manualInput"]);
    const wikiRequest =
      name === "compile" ? contracts["wiki.compile"].input.safeParse(row.params["manualInput"]) : undefined;
    const filter = requested.success ? requested.data : wikiRequest?.success ? wikiRequest.data : undefined;
    return (
      (!input.stage || (requested.success ? requested.data.stage : name) === input.stage) &&
      (!input.sourceId || filter?.sourceIds?.includes(input.sourceId)) &&
      (!input.scope || (!!filter?.scope && scopeMatches(filter.scope, input.scope)))
    );
  });
  const previous = input.cursor ? rows.findIndex(({ occurrence }) => occurrence.occurrenceId === input.cursor) : -1;
  if (input.cursor && previous < 0) throw errors.invalidInput("任务分页游标已失效");
  return { page: rows.slice(previous + 1, previous + 1 + input.limit), more: previous + 1 + input.limit < rows.length };
}
