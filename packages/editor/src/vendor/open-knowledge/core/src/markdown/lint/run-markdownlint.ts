import { resolveMarkdownlintConfig } from './default-config.ts';
import { runMarkdownlint } from './markdownlint-runner.ts';
import type { MarkdownlintSlice, LintDiagnostic } from './types.ts';

export async function lintMarkdownlint(
  text: string,
  slice: MarkdownlintSlice,
): Promise<LintDiagnostic[]> {
  return runMarkdownlint(text, resolveMarkdownlintConfig(slice.rules));
}
