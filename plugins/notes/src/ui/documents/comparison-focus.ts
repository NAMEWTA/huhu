import { createContext } from "react";
/** Resolve only the currently rendered editor surface on an explicit return, never on a parked/changed document. */
export const ComparisonFocus = createContext<(() => HTMLElement | null) | undefined>(undefined);
