import type { LucideIconNode } from 'lucide-react';
import { __iconData as botIcon } from 'lucide-react/icons/bot';
import { __iconData as link2Icon } from 'lucide-react/icons/link-2';
import { __iconData as lockIcon } from 'lucide-react/icons/lock';

export const LINK_DECORATION_ICON_ID = 'ok-file-tree-link-decoration';
export const AGENT_DECORATION_ICON_ID = 'ok-file-tree-agent-decoration';
export const RESTRICTED_DECORATION_ICON_ID = 'huhu-file-tree-restricted-decoration';

function iconNodeToSvg(iconNode: LucideIconNode[]): string {
  return iconNode
    .map(([tag, { key: _, ...attrs }]) => {
      const attrString = Object.entries(attrs)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<${tag} ${attrString} />`;
    })
    .join('');
}

function createLucideSpriteSymbol(id: string, iconNode: LucideIconNode[]): string {
  const symbolContent = iconNodeToSvg(iconNode);
  return `<symbol id="${id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbolContent}</symbol>`;
}

export const FILE_TREE_DECORATION_SYMBOLS = `
  ${createLucideSpriteSymbol(LINK_DECORATION_ICON_ID, link2Icon.node)}
  ${createLucideSpriteSymbol(AGENT_DECORATION_ICON_ID, botIcon.node)}
  ${createLucideSpriteSymbol(RESTRICTED_DECORATION_ICON_ID, lockIcon.node)}
`;
