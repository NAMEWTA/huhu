import type { build } from "vite";
export function observeRawMdxOwners(
  builder: typeof build,
  root: string,
): Promise<Record<"rich" | "raw" | "field", { static: boolean; reachable: boolean }>>;
