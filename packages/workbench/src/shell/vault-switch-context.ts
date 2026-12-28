import { createContext } from "react";

export const VaultSwitchContext = createContext<(() => void) | null>(null);
