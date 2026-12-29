import type { BuiltinPluginMeta } from "@huhu/contracts/builtin-plugin-meta";
import type { ContributionRegistry, ModuleProps } from "@huhu/workbench";
import { Button, EmptyState } from "@huhu/ui";
import { createElement, type ComponentType, type ReactNode } from "react";

type Contributions = Parameters<ContributionRegistry["register"]>[0];
export type LoadedModule = { default: ComponentType<ModuleProps> };
export type Release = () => void;

export interface BuiltinUiModuleEntry {
  readonly id: string;
  readonly title: string;
  readonly dependsOn?: readonly string[];
  readonly keepAlive: BuiltinPluginMeta["keepAlive"];
  readonly contributions: Contributions;
  loadComponent(): Promise<LoadedModule>;
  renderLoadError(error: unknown, retry: () => void): ReactNode;
  /** Connections live for the enabled interval, independently of page loads. */
  connect?(defer: (release: Release) => void): void;
  /** Drop only unmounted, already queued user intents at a confirmed source boundary. */
  discardPending?(): void;
}

export function builtinUiModule<T>(
  meta: BuiltinPluginMeta,
  initial: T,
  load: () => Promise<T>,
  select: (source: T) => Contributions,
): BuiltinUiModuleEntry {
  const { id, packageName, keepAlive } = meta;
  const selected = select(initial);
  const contributions = {
    ...selected,
    ...(selected.modules && {
      modules: selected.modules.map((module) => (module.id === id ? { ...module, keepAlive } : module)),
    }),
  };
  const title = contributions.modules?.find((module) => module.id === id)?.title ?? id;
  return {
    id,
    title,
    dependsOn: meta.dependsOn,
    keepAlive,
    contributions,
    async loadComponent() {
      const source = await load();
      // Command factories (notably the ledger quick entry) share state with their component.
      const entry = (source === initial ? contributions : select(source)).modules?.find(
        (module) => module.id === id && module.plugin === id,
      );
      if (!entry?.component) throw new Error(`Builtin module '${id}' missing in ${packageName}/ui`);
      return { default: entry.component };
    },
    renderLoadError(_error, retry) {
      return createElement(EmptyState, {
        title: `${title}加载失败`,
        action: createElement(Button, { onClick: retry }, "重试"),
      });
    },
  };
}
