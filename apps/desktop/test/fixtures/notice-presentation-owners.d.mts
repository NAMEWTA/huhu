import type { build } from "vite";
type Evidence = {
  shell: boolean;
  trigger: boolean;
  badgeMotion: boolean;
  rows: boolean;
  island: boolean;
  footer: boolean;
  listModule: boolean;
  shellAndFeatureRawBytes: number;
};
export function measureNotificationOwners(
  run: typeof build,
  root: string,
): Promise<Record<"coldHome" | "directHealth" | "publicStyles", { initial: Evidence; afterRequest: Evidence }>>;
