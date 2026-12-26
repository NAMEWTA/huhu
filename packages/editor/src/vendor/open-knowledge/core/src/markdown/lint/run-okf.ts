import { runOkfFrontmatterRules } from './okf-frontmatter/registry.ts';
import { selectEnabledOkfRules } from './okf-rules.ts';
import { runOkfRules } from './okf-runner.ts';
import type { OkfSlice, LintDiagnostic } from './types.ts';

export async function lintOkf(
  text: string,
  slice: OkfSlice,
  ctx: { docName?: string },
): Promise<LintDiagnostic[]> {
  return [
    ...runOkfRules(text, selectEnabledOkfRules(slice.rules), ctx.docName),
    ...runOkfFrontmatterRules(text, slice.rules, ctx.docName),
  ];
}
