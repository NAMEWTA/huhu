import { selectApplicableFrontmatterSchemas } from './frontmatter-selection.ts';
import { validateFrontmatterSource } from './frontmatter-validate.ts';
import type { FrontmatterSlice, LintDiagnostic } from './types.ts';

export async function lintFrontmatter(
  text: string,
  slice: FrontmatterSlice,
  ctx: { docName?: string },
): Promise<LintDiagnostic[]> {
  return validateFrontmatterSource(
    text,
    selectApplicableFrontmatterSchemas(slice.schemas, ctx.docName),
  );
}
