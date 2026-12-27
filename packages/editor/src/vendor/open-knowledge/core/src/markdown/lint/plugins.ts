import { lintOkf } from './run-okf.ts';
import { lintFrontmatter } from './run-frontmatter.ts';
import { lintMarkdownlint } from './run-markdownlint.ts';
import { resolveMarkdownlintConfig } from './default-config.ts';
import { fixMarkdownText } from './markdownlint-runner.ts';
import {
  frontmatterDefinition,
  markdownlintDefinition,
  okfDefinition,
  type LintPluginDefinition,
} from './plugin-definitions.ts';
import type {
  FrontmatterSlice,
  LintDiagnostic,
  LintPluginId,
  MarkdownlintSlice,
  OkfSlice,
} from './types.ts';

export { isLintPluginSelected } from './run-selected.ts';
export {
  DEFAULT_LINTER_CONFIG,
  selectAdvertisedFrontmatterMappings,
  selectFrontmatterOnlyConfig,
  selectGoverningFrontmatterSchemas,
  type GoverningFrontmatterSchema,
  type LinterConfig,
  type LintPluginId,
} from './plugin-definitions.ts';

export interface LintPlugin<
  Id extends LintPluginId,
  Slice extends { enabled: boolean },
> extends LintPluginDefinition<Id, Slice> {
  lint(text: string, slice: Slice, ctx: { docName?: string }): Promise<LintDiagnostic[]>;
  fix?(text: string, slice: Slice): string;
}

const markdownlintPlugin: LintPlugin<'markdownlint', MarkdownlintSlice> = {
  ...markdownlintDefinition,
  lint: lintMarkdownlint,
  fix(text, slice) {
    return fixMarkdownText(text, resolveMarkdownlintConfig(slice.rules));
  },
};

const frontmatterPlugin: LintPlugin<'frontmatter', FrontmatterSlice> = {
  ...frontmatterDefinition,
  lint: lintFrontmatter,
};

const okfPlugin: LintPlugin<'okf', OkfSlice> = {
  ...okfDefinition,
  lint: lintOkf,
};

export const LINT_PLUGINS = [markdownlintPlugin, frontmatterPlugin, okfPlugin] as const;
