// Capture the exact delimiters so an update does not respell either fence.
export const FRONTMATTER_RE = /^(\uFEFF?---[ \t]*\r?\n)((?:[\s\S]*?\r?\n)?)(---[ \t]*(?:\r?\n|$))/;
