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
} from "@huhu/workbench";
import { useCallback, useLayoutEffect, useRef } from "react";

export function WorkbenchCommandPalette({ registry, ui }: Pick<CommandPaletteProps, "registry" | "ui">) {
  const client = useEngine();
  const current = useRef<EngineClient | null>(null);
  useLayoutEffect(() => {
    current.current = client;
    return () => {
      current.current = null;
    };
  }, [client]);

  const onOpenResult = useCallback(
    ({ kind, id, path }: PaletteSearchHit, returnFocus: () => HTMLElement | null) => {
      const open = (module: "notes" | "tasks", onOpen: () => void) => {
        const source = captureOpenRequestSource(client, module);
        return ui.getState().openModule(module, {
          returnFocus,
          onOpen: () => {
            if (!source()) return;
            onOpen();
            focusOpenedModule(ui, module);
          },
          isCurrent: () =>
            source() && current.current === client && registry.getSnapshot().modules.some(({ id }) => id === module),
        });
      };
      if (kind === "task") {
        if (id) void open("tasks", () => requestOpenTask(id));
      } else {
        void open("notes", () => requestOpenPath(path, true));
      }
    },
    [client, registry, ui],
  );

  return <CommandPalette registry={registry} ui={ui} client={client} onOpenResult={onOpenResult} />;
}
