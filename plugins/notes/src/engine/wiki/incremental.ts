import { parseFrontmatter } from "@huhu/vault";
import type { WikiFact, WikiQuestion } from "./pipeline.js";
import type { WikiPage } from "./store.js";

const normalize = (value: string) => value.normalize("NFKC").toLowerCase();
const collectionClaim = /(?:全部|所有|唯一|没有|均未|无其他|\b(?:all|only|none|no other)\b)/iu;
const shape = (fact: WikiFact) => {
  const { check: _check, evidence, ...value } = fact;
  return JSON.stringify([value, [...evidence].sort((left, right) => left.evidenceId.localeCompare(right.evidenceId))]);
};

export function mentionedTopics(input: string, pages: Iterable<WikiPage>) {
  const text = normalize(input);
  return [
    ...new Set(
      [...pages].flatMap((page) => {
        if (!page.facts.length) return [];
        const { aliases } = parseFrontmatter(page.retained).data;
        const names = [
          page.title,
          ...page.facts.map(({ key }) => key),
          ...(Array.isArray(aliases) ? aliases : [aliases]),
        ];
        return names.some(
          (name) =>
            typeof name === "string" && normalize(name).trim().length > 1 && text.includes(normalize(name).trim()),
        )
          ? page.facts.map(({ key }) => key)
          : [];
      }),
    ),
  ];
}

export function reviewTopics(
  facts: WikiFact[],
  questions: WikiQuestion[],
  previous: readonly WikiPage[],
  mentioned: ReadonlySet<string>,
  corpusChanged: boolean,
  full: boolean,
) {
  const priorFacts = new Map(previous.flatMap((page) => page.facts.map((fact) => [fact.id, fact] as const)));
  const priorQuestions = new Map(previous.flatMap((page) => page.questions.map((row) => [row.id, row] as const)));
  const liveIds = new Set(facts.map(({ id }) => id));
  const liveQuestionIds = new Set(questions.map(({ id }) => id));
  const changed = new Set(mentioned);
  for (const prior of priorFacts.values()) if (!liveIds.has(prior.id)) changed.add(prior.key);
  for (const prior of priorQuestions.values()) if (!liveQuestionIds.has(prior.id)) changed.add(prior.key);
  for (const fact of facts) {
    const prior = priorFacts.get(fact.id);
    if (full || !prior || shape(prior) !== shape(fact) || (corpusChanged && collectionClaim.test(fact.statement)))
      changed.add(fact.key);
  }
  for (const question of questions) {
    const prior = priorQuestions.get(question.id);
    if (
      full ||
      corpusChanged ||
      !prior ||
      prior.question !== question.question ||
      prior.sourceId !== question.sourceId ||
      prior.factIds.some((id) => !liveIds.has(id))
    )
      changed.add(question.key);
  }
  return {
    changed,
    facts: facts.filter(({ key }) => changed.has(key)),
    questions: questions.filter(({ key }) => changed.has(key)),
    stableFacts: facts.filter(({ key }) => !changed.has(key)).map((fact) => priorFacts.get(fact.id)!),
    stableQuestions: questions
      .filter(({ key }) => !changed.has(key))
      .map((question) => priorQuestions.get(question.id)!),
  };
}

export function topicBatches(facts: readonly WikiFact[], questions: readonly WikiQuestion[]) {
  const groups = new Map<string, { facts: WikiFact[]; questions: WikiQuestion[] }>();
  for (const fact of facts) {
    const group = groups.get(fact.key) ?? { facts: [], questions: [] };
    group.facts.push(fact);
    groups.set(fact.key, group);
  }
  for (const question of questions) {
    const group = groups.get(question.key) ?? { facts: [], questions: [] };
    group.questions.push(question);
    groups.set(question.key, group);
  }

  const batches: Array<{ facts: WikiFact[]; questions: WikiQuestion[] }> = [];
  let batch = { facts: [] as WikiFact[], questions: [] as WikiQuestion[] };
  for (const group of groups.values()) {
    for (let offset = 0; offset < group.facts.length || offset === 0; offset += 24) {
      const slice = group.facts.slice(offset, offset + 24);
      const pending = offset === 0 ? group.questions : [];
      if (batch.facts.length + slice.length > 24 || batch.questions.length + pending.length > 10) {
        if (batch.facts.length || batch.questions.length) batches.push(batch);
        batch = { facts: [], questions: [] };
      }
      batch.facts.push(...slice);
      batch.questions.push(...pending);
    }
  }
  if (batch.facts.length || batch.questions.length) batches.push(batch);
  return batches;
}
