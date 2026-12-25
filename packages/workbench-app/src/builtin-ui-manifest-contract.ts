import type { ContributionRegistry, EngineClient, createUiStore } from "@huhu/workbench";

/** The registry lives in the real workbench. MCP receives the complete base
 * registry; the other builtin factories additionally capture current intent.
 * The manifest reader has no reason to import the renderer implementation graph. */
export interface BuiltinUiManifestRegistry extends ContributionRegistry {
  captureIntent(id: string, current: () => boolean): () => boolean;
}

type Contributions = Parameters<ContributionRegistry["register"]>[0];

export interface BuiltinUiManifestEntry {
  readonly id: string;
  readonly contributions: Pick<Contributions, "commands" | "modules" | "settingsPages" | "homeWidgets">;
}

/** The actual dynamically loaded producer satisfies this consumer contract in
 * its own strict project. All contribution types come from the real shared owner. */
export interface BuiltinUiManifestModule {
  readonly BuiltinUiRegistry: new () => BuiltinUiManifestRegistry;
  readonly builtinUiModules: (
    registry: BuiltinUiManifestRegistry,
    ui: ReturnType<typeof createUiStore>,
    engine: EngineClient | null,
    current: () => boolean,
  ) => readonly BuiltinUiManifestEntry[];
}
