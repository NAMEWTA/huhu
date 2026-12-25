import { z } from 'zod';
import { DEFAULT_MARKDOWNLINT_CONFIG } from './default-config.ts';
import { selectApplicableFrontmatterSchemas } from './frontmatter-selection.ts';
import {
  OKF_FRONTMATTER_ONLY_TOGGLES,
  okfAdvertisedSchemaMappings,
  selectOkfFrontmatterSchemas,
} from './okf-frontmatter/metadata.ts';
import {
  type FrontmatterSchemaMapping,
  type FrontmatterSlice,
  type LintPluginId,
  MARKDOWNLINT_RULE_SEVERITIES,
  type MarkdownlintSlice,
  type OkfSlice,
} from './types.ts';

const MarkdownlintRuleSettingSchema = z.union([
  z.boolean(),
  z.enum(MARKDOWNLINT_RULE_SEVERITIES),
  z.record(z.string(), z.unknown()),
]);

export interface GoverningFrontmatterSchema {
  schema: Record<string, unknown>;
}

export interface LintPluginDefinition<Id extends LintPluginId, Slice extends { enabled: boolean }> {
  id: Id;
  sliceSchema: z.ZodType<Slice>;
  defaultSlice: Slice;
  frontmatter?: {
    schemasForDoc(slice: Slice, docName: string): readonly GoverningFrontmatterSchema[];
    narrowSliceToFrontmatter(slice: Slice): Slice;
    advertisedMappings(slice: Slice): readonly FrontmatterSchemaMapping[];
  };
}

export const markdownlintDefinition: LintPluginDefinition<'markdownlint', MarkdownlintSlice> = {
  id: 'markdownlint',
  sliceSchema: z.object({
    enabled: z.boolean(),
    rules: z.record(z.string(), MarkdownlintRuleSettingSchema),
  }),
  defaultSlice: { enabled: false, rules: DEFAULT_MARKDOWNLINT_CONFIG },
};

const FrontmatterSchemaEntrySchema = z.object({
  appliesTo: z.union([z.string(), z.array(z.string())]).optional(),
  file: z.string(),
  enabled: z.boolean().optional(),
  key: z.string().optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
});

export const frontmatterDefinition: LintPluginDefinition<'frontmatter', FrontmatterSlice> = {
  id: 'frontmatter',
  sliceSchema: z.object({
    enabled: z.boolean(),
    schemas: z.array(FrontmatterSchemaEntrySchema),
  }),
  defaultSlice: { enabled: false, schemas: [] },
  frontmatter: {
    schemasForDoc: (slice, docName) => selectApplicableFrontmatterSchemas(slice.schemas, docName),
    narrowSliceToFrontmatter: (slice) => slice,
    advertisedMappings: (slice) => slice.schemas,
  },
};

export const okfDefinition: LintPluginDefinition<'okf', OkfSlice> = {
  id: 'okf',
  sliceSchema: z.object({
    enabled: z.boolean(),
    rules: z.record(z.string(), z.boolean()).optional(),
    generate: z.object({ index: z.boolean().optional() }).optional(),
  }),
  defaultSlice: { enabled: false },
  frontmatter: {
    schemasForDoc: (slice, docName) => selectOkfFrontmatterSchemas(slice.rules, docName),
    narrowSliceToFrontmatter: (slice) => ({
      ...slice,
      rules: { ...slice.rules, ...OKF_FRONTMATTER_ONLY_TOGGLES },
    }),
    advertisedMappings: (slice) => okfAdvertisedSchemaMappings(slice.rules),
  },
};

export const LINT_PLUGIN_DEFINITIONS = [
  markdownlintDefinition,
  frontmatterDefinition,
  okfDefinition,
] as const;

type LintPluginEntry = (typeof LINT_PLUGIN_DEFINITIONS)[number];

export type { LintPluginId };

export type LinterConfig = {
  enabled: boolean;
  plugins: {
    [K in LintPluginId]: Extract<LintPluginEntry, { id: K }> extends LintPluginDefinition<
      K,
      infer S
    >
      ? S
      : never;
  };
};

export const DEFAULT_LINTER_CONFIG: LinterConfig = {
  enabled: true,
  plugins: Object.fromEntries(
    LINT_PLUGIN_DEFINITIONS.map((plugin) => [plugin.id, plugin.defaultSlice]),
  ) as LinterConfig['plugins'],
};

export function isLintPluginSelected(config: LinterConfig, id: LintPluginId): boolean {
  return config.enabled && config.plugins[id]?.enabled === true;
}

export function selectGoverningFrontmatterSchemas(
  config: LinterConfig | null,
  docName: string | undefined,
): GoverningFrontmatterSchema[] {
  if (!config?.enabled || docName === undefined || docName === '') return [];
  const governing: GoverningFrontmatterSchema[] = [];
  for (const plugin of LINT_PLUGIN_DEFINITIONS) {
    if (plugin.frontmatter === undefined) continue;
    const slice = config.plugins[plugin.id];
    if (slice?.enabled !== true) continue;
    governing.push(...plugin.frontmatter.schemasForDoc(slice as never, docName));
  }
  return governing;
}

export function selectAdvertisedFrontmatterMappings(
  config: LinterConfig | null,
): FrontmatterSchemaMapping[] {
  if (!config?.enabled) return [];
  const advertised: FrontmatterSchemaMapping[] = [];
  for (const plugin of LINT_PLUGIN_DEFINITIONS) {
    if (plugin.frontmatter === undefined) continue;
    const slice = config.plugins[plugin.id];
    if (slice?.enabled !== true) continue;
    advertised.push(...plugin.frontmatter.advertisedMappings(slice as never));
  }
  return advertised;
}

export function selectFrontmatterOnlyConfig(config: LinterConfig): LinterConfig {
  const plugins = Object.fromEntries(
    LINT_PLUGIN_DEFINITIONS.map((plugin) => {
      const slice = config.plugins[plugin.id] ?? plugin.defaultSlice;
      if (plugin.frontmatter === undefined) return [plugin.id, { ...slice, enabled: false }];
      return [plugin.id, plugin.frontmatter.narrowSliceToFrontmatter(slice as never)];
    }),
  ) as LinterConfig['plugins'];
  return { ...config, plugins };
}
