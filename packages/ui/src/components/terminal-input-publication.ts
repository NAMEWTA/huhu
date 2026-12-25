import type { TerminalInput } from "./TerminalView.js";

type Listener = (input: TerminalInput | undefined) => void;

/** The committed React receiver and the live transport grant are separate lifetimes.
 * A retained callback is permanently unavailable once either lifetime ends. */
export function createTerminalInputPublication() {
  let scope: object | undefined;
  let listener: Listener | undefined;
  let source: TerminalInput | undefined;
  let active: { listener: Listener; source: TerminalInput; input: TerminalInput } | undefined;
  function sync() {
    if (active && active.listener === listener && active.source === source) return;
    const previous = active;
    active = undefined;
    const owner = listener;
    const granted = source;
    previous?.listener(undefined);
    // A receiver may synchronously detach or change ownership while it is notified.
    if (!owner || !granted || active || owner !== listener || granted !== source) return;
    const input: TerminalInput = (text, enter) => (active?.input === input ? granted(text, enter) : "unavailable");
    if (granted.sendKeys)
      input.sendKeys = (keys) => {
        if (active?.input === input) granted.sendKeys?.(keys);
      };
    active = { listener: owner, source: granted, input };
    owner(input);
  }
  return {
    select(nextScope: object, next: Listener | undefined) {
      if (scope !== nextScope) source = undefined;
      scope = nextScope;
      listener = next;
      sync();
    },
    detach(priorScope: object, prior: Listener | undefined) {
      if (scope !== priorScope || listener !== prior) return;
      listener = undefined;
      sync();
    },
    grant(owner: object, next: TerminalInput) {
      if (scope !== owner) return;
      source = next;
      sync();
    },
    published(owner: object) {
      return scope === owner && active !== undefined;
    },
    revoke(owner: object) {
      if (scope !== owner) return;
      source = undefined;
      sync();
    },
  };
}
