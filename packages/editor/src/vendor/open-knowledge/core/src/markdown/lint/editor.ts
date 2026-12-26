// Renderer consumers need configuration and field metadata synchronously. The validators remain the
// original implementations; each already-async validation loads only its selected backend.
export type * from './index.ts';
export {
  DEFAULT_LINTER_CONFIG,
  LINT_PLUGIN_DEFINITIONS,
  selectFrontmatterOnlyConfig,
  selectGoverningFrontmatterSchemas,
} from './plugin-definitions.ts';
export {
  FrontmatterSchemasListSuccessSchema,
  LintConfigResponseSchema,
  LintFixResultSchema,
  ValidationAuditCountsResponseSchema,
  ValidationAuditResponseSchema,
  toEffectiveBase,
} from './config-schemas.ts';
export { isFrontmatterScoped } from './types.ts';
export { isAuditEmptyScopeWarning } from './validation-run-sources.ts';
export { countDiagnosticsBySource } from './validation-counts.ts';
export { MARKDOWNLINT_RULE_CATALOG } from './rule-catalog.generated.ts';
export { lintDocument } from './run-selected.ts';
