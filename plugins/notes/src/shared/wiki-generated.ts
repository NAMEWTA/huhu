import { replaceBody } from "@huhu/vault/frontmatter";
import { GeneratedEnd, GeneratedStart, generatedBlocks } from "./wiki.js";

/** Replace only a complete, unambiguous generated section. Preserve the author's surrounding text. */
export function replaceGenerated(text: string, generated: string, block = generatedBlocks(text)) {
  if (!block) return;
  return replaceBody(text, block.before + GeneratedStart + "\n" + generated + "\n" + GeneratedEnd + block.after);
}
