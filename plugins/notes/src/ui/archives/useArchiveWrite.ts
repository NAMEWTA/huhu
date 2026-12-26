import { useCapability, useDiscoveredCapabilities } from "@huhu/workbench";

export function useArchiveWrite() {
  const vault = useCapability<{ readOnly: boolean }>("vault.info", { view: "metadata" });
  const permissions = useDiscoveredCapabilities();
  return (capability: string) =>
    !vault.error &&
    vault.data?.readOnly === false &&
    !permissions.error &&
    !!permissions.data?.some(({ name }) => name === capability);
}
