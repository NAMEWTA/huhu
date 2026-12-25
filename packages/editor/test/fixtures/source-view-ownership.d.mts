import type { build } from "vite";
export function measureSourceViewOwnership(
  builder: typeof build,
  root: string,
): Promise<Record<"rich" | "direct", { eager: boolean; reachable: boolean }>>;
