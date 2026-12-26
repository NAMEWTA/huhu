import type { ComponentPropsWithRef } from "react";
import { Button, type ButtonProps } from "./ui.js";

/** Controlled title-bar launcher paired with a search results list. Query
 * ownership, keyboard dispatch and the active option stay with the consumer. */
export function TitlebarSearchButton({
  open,
  listId,
  label,
  hint,
  shortcut,
  ...button
}: Omit<ButtonProps, "children" | "variant" | "layout"> & {
  open: boolean;
  listId: string;
  label: string;
  hint: string;
  shortcut: string;
}) {
  return (
    <Button
      {...button}
      variant="ghost"
      layout="titlebar-search"
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? listId : undefined}
    >
      <span className="hu-titlebar-search-hint" aria-hidden>
        {hint} <kbd>{shortcut}</kbd>
      </span>
    </Button>
  );
}

/** The owning dialog coordinates focus, selection and command dispatch. */
export function TitlebarSearchField({
  open,
  listId,
  regionLabel,
  closeKey,
  panelTestId,
  ...input
}: Omit<ComponentPropsWithRef<"input">, "role" | "aria-expanded" | "aria-autocomplete" | "aria-controls"> & {
  open: boolean;
  listId: string;
  regionLabel: string;
  closeKey: string;
  panelTestId?: string;
}) {
  return (
    <div
      className="hu-titlebar-search-panel"
      role="search"
      aria-label={regionLabel}
      data-testid={panelTestId}
      aria-hidden={!open || undefined}
      inert={!open}
      data-closing={!open || undefined}
    >
      <div className="hu-palette-search">
        <input {...input} role="combobox" aria-expanded={open} aria-autocomplete="list" aria-controls={listId} />
        <kbd>{closeKey}</kbd>
      </div>
    </div>
  );
}
