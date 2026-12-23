export type SpaceFocus = { tab: string; leaf: string; sessionId: string | null };
export type WorkspaceLocation = { spaceId: string } & (
  | { kind: "space" }
  | { kind: "session"; sessionId: string }
  | ({ kind: "pane" } & SpaceFocus)
);

export function parseWorkspaceLocation(target: string): WorkspaceLocation | undefined {
  const [spaceId, kind, first, second, third, ...extra] = target.split("/");
  if (!spaceId || extra.length) return;
  if (!kind && first === undefined) return { kind: "space", spaceId };
  if (kind === "session" && first && second === undefined) return { kind, spaceId, sessionId: first };
  if (kind === "pane" && first && second) return { kind, spaceId, tab: first, leaf: second, sessionId: third ?? null };
}

export function workspacePaneLocation(spaceId: string, { tab, leaf, sessionId }: SpaceFocus) {
  return [spaceId, "pane", tab, leaf, ...(sessionId ? [sessionId] : [])].join("/");
}

function read(vault: string, key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(`huhu.homecli.navigation.${vault}.${key}`) ?? "null");
  } catch {
    return null;
  }
}

function write(vault: string, key: string, value: string | SpaceFocus | null) {
  try {
    localStorage.setItem(`huhu.homecli.navigation.${vault}.${key}`, JSON.stringify(value));
  } catch {
    // Private browsing can disable local storage.
  }
}

export function readSpaceSelection(vault: string) {
  const value = read(vault, "space");
  return typeof value === "string" ? value : null;
}

export function rememberSpaceSelection(vault: string, id: string | null) {
  write(vault, "space", id);
}

export function restoreSpaceSelection(
  saved: string | null,
  spaces: readonly { id: string; hidden: boolean; root: string; binding?: { status: string } | undefined }[],
) {
  return saved
    ? (spaces.find(
        ({ id, hidden, root, binding }) => id === saved && !hidden && root && binding?.status !== "needs-binding",
      )?.id ?? null)
    : null;
}

export function readSpaceFocus(vault: string, id: string): SpaceFocus | undefined {
  const value = read(vault, id);
  if (
    value &&
    typeof value === "object" &&
    "tab" in value &&
    typeof value.tab === "string" &&
    "leaf" in value &&
    typeof value.leaf === "string" &&
    "sessionId" in value &&
    (value.sessionId === null || typeof value.sessionId === "string")
  ) {
    return { tab: value.tab, leaf: value.leaf, sessionId: value.sessionId };
  }
}

export function rememberSpaceFocus(vault: string, id: string, focus: SpaceFocus | null) {
  write(vault, id, focus);
}
