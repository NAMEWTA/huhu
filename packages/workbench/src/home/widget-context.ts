import type { DashboardBoard } from "@huhu/contracts";
import { createContext } from "react";

// Shared by the dashboard and the Tasks contribution. Reading a card's context
// must not make the host, login page or direct Notes route load the layout grid.
export const HomeTaskCardContext = createContext<{
  title: DashboardBoard["instances"][number]["title"];
  reportCount: (count: number) => () => void;
} | null>(null);
