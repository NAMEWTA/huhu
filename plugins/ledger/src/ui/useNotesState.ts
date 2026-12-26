import type { PluginStatus } from "@huhu/contracts";
import { useCapability } from "@huhu/workbench";

export type OpenResource = (path: string) => void;

export function useNotesState() {
  const query = useCapability<PluginStatus[]>("plugins.list", {});
  const notes = query.isError ? undefined : query.data?.find(({ id }) => id === "notes");
  const available = notes?.runtimeState === "active";
  const disabled = notes?.runtimeState === "inactive" && notes.desiredEnabled === false;
  return { ...query, available, disabled, unavailable: !query.isError && !!query.data && !available };
}
