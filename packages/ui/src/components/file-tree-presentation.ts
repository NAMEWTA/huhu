import type { CSSProperties } from "react";
import { FILE_ICON_EXTENSIONS, fileIconSprite } from "./FileIcon.js";

const sprite = fileIconSprite();
const extensions = Object.fromEntries(Object.entries(FILE_ICON_EXTENSIONS).map(([extension, kind]) => [extension, sprite.icon(kind)]));

export function fileTreeIcons(extraSymbols = "") {
  return {
    set: "none" as const,
    spriteSheet: `<svg data-icon-sprite aria-hidden="true" width="0" height="0">${sprite.symbols}${extraSymbols}</svg>`,
    byFileExtension: extensions,
    byFileName: Object.fromEntries(Object.keys(extensions).map((extension) => [`.${extension}`, sprite.icon("file")])),
    remap: { "file-tree-icon-file": sprite.icon("file") },
  };
}

/** Pierre 原有的展开箭头旁边使用 Huhu 的开合文件夹字形。 */
export function applyFileTreeFolderIcon(row: HTMLElement) {
  row.dataset.fileIcon = "folder";
  const open = row.getAttribute("aria-expanded") === "true" || row.dataset.fileTreeStickyRow === "true";
  const icon = sprite.icon(open ? "folder-open" : "folder");
  let svg = row.querySelector<SVGSVGElement>("[data-huhu-folder-icon]");
  if (!svg) {
    const chevron = row.querySelector('[data-item-section="icon"] svg');
    if (!chevron) return;
    const svgNamespace = "http://www.w3.org/2000/svg";
    svg = row.ownerDocument.createElementNS(svgNamespace, "svg");
    svg.setAttribute("data-huhu-folder-icon", "");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("viewBox", icon.viewBox);
    svg.append(row.ownerDocument.createElementNS(svgNamespace, "use"));
    chevron.after(svg);
  }
  const use = svg.firstElementChild;
  if (use?.getAttribute("href") !== `#${icon.name}`) use?.setAttribute("href", `#${icon.name}`);
}

export const fileTreeDensity = { density: "compact", itemHeight: 28, flattenEmptyDirectories: false } as const;

export const fileTreeStyle = {
  "--trees-fg-override": "var(--text)",
  "--trees-fg-muted-override": "var(--muted)",
  "--trees-bg-override": "transparent",
  "--trees-bg-muted-override": "var(--muted-bg)",
  "--trees-selected-fg-override": "var(--text)",
  "--trees-selected-bg-override": "var(--accent-soft)",
  "--trees-focus-ring-color-override": "var(--accent)",
  "--trees-selected-focused-border-color-override": "var(--accent)",
  "--trees-font-family-override": "var(--font-ui)",
  "--trees-font-size-override": "var(--fs-list)",
  "--trees-icon-width-override": "16px",
  "--trees-level-gap-override": "3px",
  "--trees-item-padding-x-override": "3px",
  "--trees-padding-inline-override": "3px",
  "--trees-item-row-gap-override": "6px",
  "--trees-border-radius-override": "4px",
} as CSSProperties;

export const fileTreeRowCSS = `
  [data-type="item"] {
    border-inline-start: 1px solid transparent;
  }
  [data-item-selected="true"] {
    border-inline-start-color: var(--accent-strong);
  }
  [data-item-section="icon"] {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: 34px;
    color: var(--text);
  }
  [data-item-type="file"] > [data-item-section="icon"]::before {
    content: "";
    flex: 0 0 12px;
  }
  [data-item-type="folder"] > [data-item-section="icon"] > svg:first-child {
    width: 12px;
    height: 12px;
    color: var(--muted);
  }
  [data-item-section="content"] { unicode-bidi: plaintext; }
  [data-item-section="decoration"] { margin-inline-start: auto; }
  [data-item-section="decoration"] > span { font: 600 var(--fs-meta) var(--font-mono); }
  @media (forced-colors: active) {
    [data-item-selected="true"] { border-inline-start: 3px solid Highlight; }
    [data-type="item"]:focus-visible { outline: 2px solid Highlight; outline-offset: -2px; }
  }
`;
