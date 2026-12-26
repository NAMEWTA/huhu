import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";
import { getSharedMarkdownManager } from "@/editor/utils/md-singleton";
import { stripFrontmatter } from "../vendor/open-knowledge/core/src/extensions/frontmatter";

export interface OutlineHeading {
  level: number;
  title: string;
  line: number;
}

export function outlineHeadings(source: string): OutlineHeading[] {
  const { frontmatter, body } = stripFrontmatter(source);
  const lineOffset = (frontmatter.match(/\n/g) ?? []).length;
  const headings: OutlineHeading[] = [];
  visit(getSharedMarkdownManager().parseToEditorMdast(body), "heading", (node) => {
    if (node.position)
      headings.push({ level: node.depth, title: toString(node), line: lineOffset + node.position.start.line });
  });
  return headings;
}
