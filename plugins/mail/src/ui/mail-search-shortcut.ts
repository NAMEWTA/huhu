/** Mail owns shortcuts only while its actual DOM pane is interactive. The shell's Mod+K listener runs later. */
export function mailSearchShortcut(
  event: KeyboardEvent,
  owner: HTMLElement,
  active: boolean,
  searchOpen: boolean,
): "open" | "consume" | null {
  if (
    !active ||
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.altKey ||
    event.getModifierState("AltGraph")
  )
    return null;
  const key = event.key.toLowerCase();
  const modK = event.ctrlKey !== event.metaKey && !event.shiftKey && key === "k";
  const slash = !event.ctrlKey && !event.metaKey && !event.shiftKey && key === "/";
  const ctrlShiftF = event.ctrlKey && !event.metaKey && event.shiftKey && key === "f";
  if (!modK && !slash && !ctrlShiftF) return null;
  const path = event.composedPath();
  // React events can bubble through portals that do not belong to the physical Mail pane.
  if (!path.includes(owner)) return null;
  const elements = path.filter((entry): entry is Element => entry instanceof Element);
  if (elements.some((entry) => entry.matches('dialog, [role="dialog"], [role="alertdialog"], [inert], [hidden]')))
    return null;
  if (
    owner.ownerDocument.querySelector(
      'dialog[open], [data-testid="command-palette"]:not([inert]):not([aria-hidden="true"])',
    )
  )
    return null;
  // Preserve the existing Mod+K command on ordinary Mail controls; editable content owns
  // editor commands. The two backup shortcuts never interrupt native text entry.
  if (elements.some((entry) => entry.matches('[contenteditable]:not([contenteditable="false"])'))) return null;
  if (
    !modK &&
    elements.some((entry) =>
      entry.matches('input, textarea, select, [role="textbox"], [role="combobox"], [role="searchbox"]'),
    )
  )
    return null;
  return event.repeat || searchOpen ? "consume" : "open";
}
