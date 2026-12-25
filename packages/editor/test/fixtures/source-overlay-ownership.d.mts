import type { build } from "vite";
export function measureSourceOverlayOwnership(
  builder: typeof build,
  root: string,
): Promise<Record<"rich" | "find" | "replace" | "passages" | "directSource", { eager: string[]; reachable: string[] }>>;
