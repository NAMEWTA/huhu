import { createContext } from "react";

export type DirectoryFilter = (dir: string) => boolean;
export type WatchDirectories = (
  changed: (affected: DirectoryFilter) => void,
  expanded: () => string[],
) => () => void;

/** Per-tree notifications. Other vaults and unrelated explorer surfaces must not refresh. */
export const TreeRefresh = createContext<WatchDirectories | undefined>(undefined);
