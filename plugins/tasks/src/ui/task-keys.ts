/** Older browsers handle native picker Escape without exposing the popup as a CSS state. */
export function isOpenSelect(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLSelectElement &&
    typeof CSS !== "undefined" &&
    CSS.supports?.("selector(select:open)") === true &&
    target.matches("select:open")
  );
}
