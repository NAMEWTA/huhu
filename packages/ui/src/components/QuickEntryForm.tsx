import type { ComponentProps } from "react";
import { EntryForm } from "./ui.js";

/** A single focus ring around text entry, with independent keyboard focus on adjacent actions. */
export function QuickEntryForm(props: Omit<ComponentProps<typeof EntryForm>, "variant">) {
  return (
    <div className="hu-quick-entry">
      <EntryForm {...props} />
    </div>
  );
}
