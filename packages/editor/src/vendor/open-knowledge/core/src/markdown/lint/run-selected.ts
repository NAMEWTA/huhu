import { errorMessage } from './failure-message.ts';
import type { LintPluginFailureReporter } from './plugin-failure.ts';
import type { LinterConfig } from './plugin-definitions.ts';
import { LINT_PLUGIN_IDS, type LintDiagnostic, type LintPluginId } from './types.ts';

export function isLintPluginSelected(config: LinterConfig, id: LintPluginId): boolean {
  return config.enabled && config.plugins[id]?.enabled === true;
}

// Each asynchronous validation path imports only the engine actually selected. The public synchronous
// fix API remains in index.ts and its original markdownlint implementation is not deferred.
type Runner<Id extends LintPluginId> = (
  text: string,
  slice: LinterConfig['plugins'][Id],
  ctx: { docName?: string },
) => Promise<LintDiagnostic[]>;
const run = {
  markdownlint: async (text, slice) =>
    (await import('./run-markdownlint.ts')).lintMarkdownlint(text, slice),
  frontmatter: async (text, slice, ctx) =>
    (await import('./run-frontmatter.ts')).lintFrontmatter(text, slice, ctx),
  okf: async (text, slice, ctx) => (await import('./run-okf.ts')).lintOkf(text, slice, ctx),
} satisfies { [Id in LintPluginId]: Runner<Id> };

export async function lintDocument(
  text: string,
  config: LinterConfig,
  docName?: string,
  onPluginFailure?: LintPluginFailureReporter,
): Promise<LintDiagnostic[]> {
  if (!config.enabled) return [];
  const diagnostics: LintDiagnostic[] = [];
  for (const id of LINT_PLUGIN_IDS) {
    if (!isLintPluginSelected(config, id)) continue;
    const slice = config.plugins[id];
    try {
      diagnostics.push(...(await run[id](text, slice as never, { docName })));
    } catch (err) {
      console.warn(`[lint] plugin "${id}" failed${docName ? ` on "${docName}"` : ''}`, err);
      onPluginFailure?.({
        source: id,
        phase: 'lint',
        ...(docName === undefined ? {} : { docName }),
        message: errorMessage(err),
      });
    }
  }
  return diagnostics;
}
