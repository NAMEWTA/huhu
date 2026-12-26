import type { build } from "vite";

export function traceModeSwitchOwners(
  builder: typeof build,
  root: string,
): Promise<
  Record<"rich" | "tiptap" | "bubble" | "source", { packages: string[]; nativeFlash: boolean; entryRendered: boolean }>
>;
