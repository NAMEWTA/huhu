let openSearch: (() => void) | undefined;
let pending: (() => boolean) | undefined;

export async function requestMailSearch(
  openMail: (() => boolean | void | Promise<boolean | void>) | undefined,
  isCurrent: () => boolean,
) {
  if (!isCurrent() || showSearch()) return;
  if (!openMail || (await openMail()) === false || !isCurrent()) return;
  if (!showSearch()) pending = isCurrent;
}

export function discardInvalidMailSearch() {
  if (pending && !pending()) pending = undefined;
}

function showSearch(): boolean {
  if (!openSearch) return false;
  openSearch();
  return true;
}

export function onMailSearchRequest(open: () => void) {
  openSearch = open;
  const valid = pending;
  pending = undefined;
  if (valid?.()) open();
  return () => {
    if (openSearch === open) openSearch = undefined;
  };
}
