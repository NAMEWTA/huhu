// A parked editor and the incoming editor may overlap during a tab transition.
const hosts = new Set<{ root: HTMLElement; navigate: () => void }>();
function hashChanged() {
  const visible = [...hosts].filter(
    ({ root }) => root.isConnected && !root.closest("[hidden],[inert],[aria-hidden=true]"),
  );
  const owner = visible.find(({ root }) => root.contains(document.activeElement)) ?? visible.at(-1);
  owner?.navigate();
}
export function listenForDocumentHash(root: HTMLElement, navigate: () => void) {
  const entry = { root, navigate };
  if (!hosts.size) window.addEventListener("hashchange", hashChanged);
  hosts.add(entry);
  return () => {
    if (hosts.delete(entry) && !hosts.size) window.removeEventListener("hashchange", hashChanged);
  };
}

// A lease is released exactly once, including when a panel unmounts before the editor.
export function readOnlyLeases(set: (value: boolean) => void) {
  const owners = new Set<symbol>();
  return () => {
    const owner = Symbol();
    owners.add(owner);
    if (owners.size === 1) set(true);
    return () => {
      if (owners.delete(owner) && !owners.size) set(false);
    };
  };
}
