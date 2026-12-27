import {
  FrontmatterSchemasListSuccessSchema,
  LINT_PLUGIN_DEFINITIONS,
  LintConfigResponseSchema,
  type LinterConfig,
  LintFixResultSchema,
  selectFrontmatterOnlyConfig,
} from '@inkeep/open-knowledge-core/markdown/lint/editor';
import { enumConstraintsForDoc } from '@/lib/frontmatter-enum-constraints';
import { schemaFieldsForDoc } from '@/lib/frontmatter-schema-fields';

export { FrontmatterSchemasListSuccessSchema, LintConfigResponseSchema, LintFixResultSchema };

// Derive the field controls and validation scope from the same validated response.
export function propertiesForDoc(config: LinterConfig, docName: string) {
  const active =
    config.enabled &&
    LINT_PLUGIN_DEFINITIONS.some(
      (plugin) => plugin.frontmatter !== undefined && config.plugins[plugin.id]?.enabled === true,
    );
  return {
    enumConstraints: enumConstraintsForDoc(config, docName),
    schemaFields: schemaFieldsForDoc(config, docName),
    frontmatterConfig: active ? selectFrontmatterOnlyConfig(config) : null,
  };
}
