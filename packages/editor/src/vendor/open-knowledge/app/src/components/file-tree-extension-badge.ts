import { applyFileTreeFolderIcon, extensionOf, fileIconKind } from '@huhu/ui';

export const OK_EXT_BADGE_ATTR = 'data-ok-ext-badge';
export const OK_EXT_ROW_ATTR = 'data-ok-ext-row';
export const OK_FULLNAME_ROW_ATTR = 'data-ok-fullname-row';

export const FILE_TREE_EXT_BADGE_CSS = `
  [data-item-selected='true'][data-file-icon='markdown'] [data-item-section='icon'] {
    color: var(--trees-selected-fg);
  }
  [data-type='item'][${OK_EXT_ROW_ATTR}] [data-truncate-segment-priority]:last-child {
    display: none;
  }
  [data-type='item'][${OK_FULLNAME_ROW_ATTR}] [data-truncate-segment-priority]:last-child {
    display: none;
  }
  [${OK_EXT_BADGE_ATTR}] {
    display: inline-block;
    margin-left: 0.375rem;
    margin-right: 0.25rem;
    align-self: center;
    color: var(--trees-fg-muted);
    font-size: var(--fs-meta);
    font-variant-numeric: tabular-nums;
    text-transform: uppercase;
    flex-shrink: 0;
    pointer-events: none;
    user-select: none;
  }
`;

export type FolderCount = (path: string) => { text: string; description: string } | undefined;

export function applyExtensionBadges(root: ParentNode, folderCount?: FolderCount): void {
  const rows = root.querySelectorAll<HTMLElement>('[data-type="item"][data-item-path]');
  for (const row of rows) {
    const treePath = row.dataset.itemPath;
    const count = treePath?.endsWith('/') ? folderCount?.(treePath.slice(0, -1)) : undefined;
    if (count) {
      row.setAttribute('aria-description', count.description);
      row.setAttribute('data-ok-folder-count', '');
    } else if (row.hasAttribute('data-ok-folder-count')) {
      row.removeAttribute('aria-description');
      row.removeAttribute('data-ok-folder-count');
    }
    if (!treePath) {
      clearExtensionRow(row);
      continue;
    }
    if (treePath.endsWith('/')) {
      applyFileTreeFolderIcon(row);
      applyFullNameEndTruncation(row, treePath);
      if (count === undefined) removeStaleBadge(row);
      else upsertBadge(row, count.text);
      continue;
    }
    row.querySelector('[data-huhu-folder-icon]')?.remove();
    const kind = fileIconKind(treePath);
    row.setAttribute('data-file-icon', kind);
    const ext = extensionOf(treePath);
    if (!ext) {
      clearExtensionRow(row);
      continue;
    }

    const basenameSeg = resolveBasenameSegment(row);
    if (!basenameSeg) continue;

    row.setAttribute(OK_EXT_ROW_ATTR, '');
    row.removeAttribute(OK_FULLNAME_ROW_ATTR);
    trimTrailingDotInBasenameSegment(basenameSeg);

    if (ext === 'md') {
      removeStaleBadge(row);
      continue;
    }
    upsertBadge(row, ext.toUpperCase());
  }
}

function removeStaleBadge(row: HTMLElement): void {
  const badge = row.querySelector<HTMLElement>(`[${OK_EXT_BADGE_ATTR}]`);
  if (badge) badge.remove();
}

function clearExtensionRow(row: HTMLElement): void {
  row.removeAttribute(OK_EXT_ROW_ATTR);
  row.removeAttribute(OK_FULLNAME_ROW_ATTR);
  removeStaleBadge(row);
}

function resolveBasenameSegment(row: HTMLElement): HTMLElement | null {
  const truncateGroup = row.querySelector<HTMLElement>('[data-truncate-group-container="middle"]');
  if (!truncateGroup) return null;
  const segments = truncateGroup.querySelectorAll<HTMLElement>('[data-truncate-segment-priority]');
  if (segments.length < 2) return null;
  return segments[0] ?? null;
}

function applyFullNameEndTruncation(row: HTMLElement, treePath: string): void {
  row.removeAttribute(OK_EXT_ROW_ATTR);

  const basenameSeg = resolveBasenameSegment(row);
  const name = leafName(treePath);
  if (!basenameSeg || !name) {
    row.removeAttribute(OK_FULLNAME_ROW_ATTR);
    return;
  }

  setSegmentText(basenameSeg, name);
  row.setAttribute(OK_FULLNAME_ROW_ATTR, '');
}

function leafName(treePath: string): string {
  const trimmed = treePath.replace(/\/+$/, '');
  const slash = trimmed.lastIndexOf('/');
  return slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
}

function mapSegmentTextNodes(segment: HTMLElement, transform: (current: string) => string): void {
  const contentDivs = segment.querySelectorAll<HTMLElement>('[data-truncate-content]');
  for (const contentDiv of contentDivs) {
    const firstChild = contentDiv.firstChild;
    if (!firstChild || firstChild.nodeType !== Node.TEXT_NODE) continue;
    const current = firstChild.textContent ?? '';
    const next = transform(current);
    if (next !== current) firstChild.textContent = next;
  }
}

function setSegmentText(segment: HTMLElement, text: string): void {
  mapSegmentTextNodes(segment, () => text);
}

function trimTrailingDotInBasenameSegment(basenameSeg: HTMLElement): void {
  mapSegmentTextNodes(basenameSeg, (current) => current.replace(/\.+$/, ''));
}

function upsertBadge(row: HTMLElement, label: string): void {
  let badge = row.querySelector<HTMLSpanElement>(`[${OK_EXT_BADGE_ATTR}]`);
  if (!badge) {
    badge = row.ownerDocument.createElement('span');
    badge.setAttribute(OK_EXT_BADGE_ATTR, '');
    badge.setAttribute('aria-hidden', 'true');
    const actionSection = row.querySelector('[data-item-section="action"]');
    if (actionSection) {
      actionSection.before(badge);
    } else {
      row.appendChild(badge);
    }
  }
  if (badge.textContent !== label) {
    badge.textContent = label;
  }
}
