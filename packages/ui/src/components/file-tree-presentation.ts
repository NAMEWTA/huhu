import type { CSSProperties } from "react";
import { FILE_ICON_EXTENSIONS, fileIconSprite } from "./FileIcon.js";

const sprite = fileIconSprite();
const extensions = Object.fromEntries(
  Object.entries(FILE_ICON_EXTENSIONS).map(([extension, kind]) => [extension, sprite.icon(kind)]),
);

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
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", icon.viewBox);
    svg.append(row.ownerDocument.createElementNS(svgNamespace, "use"));
    chevron.after(svg);
  }
  const use = svg.firstElementChild;
  if (use?.getAttribute("href") !== `#${icon.name}`) use?.setAttribute("href", `#${icon.name}`);
}

export const fileTreeDensity = { density: "compact", itemHeight: 26, flattenEmptyDirectories: false } as const;

export const fileTreeStyle = {
  "--trees-fg-override": "var(--text)",
  "--trees-fg-muted-override": "var(--faint)",
  "--trees-bg-override": "transparent",
  "--trees-bg-muted-override": "var(--muted-bg)",
  "--trees-selected-fg-override": "var(--accent-text)",
  "--trees-selected-bg-override": "var(--accent-soft)",
  "--trees-focus-ring-color-override": "var(--focus)",
  "--trees-selected-focused-border-color-override": "var(--focus)",
  "--trees-font-family-override": "var(--font-ui)",
  "--trees-font-size-override": "var(--fs-list)",
  "--trees-icon-width-override": "14px",
  "--trees-level-gap-override": "2px",
  "--trees-item-padding-x-override": "3px",
  "--trees-padding-inline-override": "3px",
  "--trees-item-row-gap-override": "4px",
  "--trees-border-radius-override": "4px",
} as CSSProperties;

export const fileTreeRowCSS = `
  [data-type="item"] {
    border-inline-start: 2px solid transparent;
    transition: background-color var(--motion-opacity-fast) var(--ease-out);
  }
  [data-item-type="folder"] { --row-tint: var(--info); font-weight: 500; }
  [data-file-icon="markdown"] { --row-tint: var(--success); }
  :is([data-file-icon="image"], [data-file-icon="video"], [data-file-icon="audio"]) { --row-tint: var(--warning); }
  :is([data-file-icon="code"], [data-file-icon="json"], [data-file-icon="html"]) { --row-tint: var(--accent-strong); }
  :is([data-file-icon="pdf"], [data-file-icon="archive"]) { --row-tint: var(--danger); }
  [data-type="item"]:where(:not([data-item-selected="true"], [data-item-context-hover="true"], [data-item-drag-over="true"], [data-item-focused="true"], :hover)) {
    background-color: color-mix(in srgb, var(--row-tint, var(--muted)) 6%, transparent);
  }
  [data-item-type="folder"]:where(:not([data-item-selected="true"], [data-item-context-hover="true"], [data-item-drag-over="true"], [data-item-focused="true"], :hover)) {
    background-color: color-mix(in srgb, var(--info) 12%, transparent);
  }
  [data-item-type="folder"]:not([data-item-selected="true"]) [data-huhu-folder-icon] { color: var(--info-text); }
  [data-item-selected="true"] {
    border-inline-start-color: var(--accent-strong);
    /* Keep the ellipsis as legible as the selected filename, including short names. */
    --truncate-marker-opacity: 100%;
    --truncate-middle-marker-opacity: 100%;
    font-weight: 500;
  }
  [data-item-section="icon"] {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    width: 30px;
    color: var(--trees-fg-muted);
  }
  [data-item-type="file"] > [data-item-section="icon"]::before {
    content: "";
    flex: 0 0 12px;
  }
  [data-item-type="folder"] > [data-item-section="icon"] > svg:first-child {
    width: 12px;
    height: 12px;
    color: var(--trees-fg-muted);
    transition: transform var(--motion-spatial-fast) var(--ease-spring-snappy);
  }
  [data-item-selected="true"] > [data-item-section="icon"] > svg:first-child {
    color: var(--trees-selected-fg);
  }
  [data-item-section="content"] { unicode-bidi: plaintext; }
  [data-item-section="decoration"] { margin-inline-start: auto; }
  [data-item-section="decoration"] > span { font: 600 var(--fs-meta) var(--font-ui); }
  @media (forced-colors: active) {
    [data-item-selected="true"] { border-inline-start: 3px solid Highlight; }
    [data-type="item"]:focus-visible { outline: 2px solid Highlight; outline-offset: -2px; }
  }
`;
