import { validateFrontmatterSource } from '../frontmatter-validate.ts';
import type { OkfRuleToggles } from '../okf-rule-meta.ts';
import type { LintDiagnostic } from '../types.ts';
import { selectOkfFrontmatterSchemas } from './metadata.ts';
import { okfSchemaPathFor } from './paths.ts';
export * from './metadata.ts';

export function runOkfFrontmatterRules(
  text: string,
  rules: OkfRuleToggles,
  docName: string | undefined,
): LintDiagnostic[] {
  const selected = selectOkfFrontmatterSchemas(rules, docName);
  if (selected.length === 0) return [];
  return validateFrontmatterSource(
    text,
    selected.map((entry) => ({
      file: okfSchemaPathFor(entry.id),
      schema: entry.schema,
      ruleId: entry.id,
    })),
    { source: 'okf' },
  );
}
