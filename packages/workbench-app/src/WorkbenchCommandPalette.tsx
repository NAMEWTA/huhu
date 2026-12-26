import {
  captureOpenRequestSource,
  focusOpenedModule,
  CommandPalette,
  type CommandPaletteProps,
  type PaletteSearchHit,
  requestOpenPath,
  requestOpenTask,
  type EngineClient,
  useEngine,
  useDiscoveredCapabilities,
  requestKnowledgeTag,
} from "@huhu/workbench";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";

export function WorkbenchCommandPalette({ registry, ui }: Pick<CommandPaletteProps, "registry" | "ui">) {
  const client = useEngine();
  const grants = useDiscoveredCapabilities();
  const capabilities = useMemo(
    () => new Set(grants.isError || grants.isFetching ? [] : grants.data?.map(({ name }) => name)),
    [grants.data, grants.isError, grants.isFetching],
  );
  const current = useRef<{ client: EngineClient; capabilities: ReadonlySet<string> } | null>(null);
  useLayoutEffect(() => {
    current.current = { client, capabilities };
    return () => {
      current.current = null;
    };
  }, [client, capabilities]);

  const onOpenResult = useCallback(
    ({ kind, id, path }: PaletteSearchHit, returnFocus: () => HTMLElement | null) => {
      const open = (module: "notes" | "tasks", onOpen: () => void) => {
        const source = captureOpenRequestSource(client, module);
        const isCurrent = () =>
          source() &&
          current.current?.client === client &&
          current.current.capabilities === capabilities &&
          registry.getSnapshot().modules.some(({ id }) => id === module);
        return ui.getState().openModule(module, {
          returnFocus,
          onOpen: () => {
            if (!isCurrent()) return;
            onOpen();
            focusOpenedModule(ui, module);
          },
          isCurrent,
        });
      };
      if (kind === "task") {
        if (id) void open("tasks", () => requestOpenTask(id));
      } else if (kind === "tag" && id) {
        void open("notes", () => requestKnowledgeTag(client.vaultId, id));
      } else {
        void open("notes", () => requestOpenPath(path, true));
      }
    },
    [client, registry, ui, capabilities],
  );

  return (
    <CommandPalette
      registry={registry}
      ui={ui}
      capabilities={capabilities}
      discovering={grants.isFetching}
      accessFailed={grants.isError}
      refreshAccess={() => void grants.refetch()}
      client={client}
      onOpenResult={onOpenResult}
    />
  );
}
