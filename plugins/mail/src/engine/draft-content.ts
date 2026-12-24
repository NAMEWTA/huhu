import { z } from "zod";
import { attachmentRefs } from "../shared/draft-attachment-schema.js";
import { forwardContext } from "../shared/forward-context.js";
import { replyContext } from "../shared/reply-context.js";

export const uuid = z.uuidv4().toLowerCase();
export const draftRecipient = z.string().trim().toLowerCase().max(254).pipe(z.email());
const recipients = z.array(draftRecipient).max(1_000);
const maxBodyBytes = 1024 * 1024;

// Tiptap/ProseMirror document JSON. Preserve editor node and mark attributes as supplied.
const editorAttributes = z.record(z.string(), z.json());
const editorMark = z.strictObject({ type: z.string().min(1), attrs: editorAttributes.optional() });
type EditorNode = {
  type: string;
  attrs?: z.infer<typeof editorAttributes> | undefined;
  marks?: z.infer<typeof editorMark>[] | undefined;
  text?: string | undefined;
  content?: EditorNode[] | undefined;
};
const editorNode: z.ZodType<EditorNode> = z.lazy(() =>
  z.strictObject({
    type: z.string().min(1),
    attrs: editorAttributes.optional(),
    marks: z.array(editorMark).optional(),
    text: z.string().optional(),
    content: z.array(editorNode).optional(),
  }),
);
const editorDocument = z
  .strictObject({ type: z.literal("doc"), attrs: editorAttributes.optional(), content: z.array(editorNode).optional() })
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc)) <= maxBodyBytes, "富文本草稿不能超过 1 MiB");

export const draftContent = z.strictObject({
  accountId: uuid.nullable(),
  to: recipients,
  cc: recipients,
  bcc: recipients,
  subject: z.string().max(8192),
  body: editorDocument,
  reply: replyContext.optional(),
  forward: forwardContext.optional(),
});
export const storedDraftContent = draftContent.extend({ attachments: attachmentRefs.optional() });
export type DraftContent = z.infer<typeof draftContent>;
export type StoredDraftContent = z.infer<typeof storedDraftContent>;

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const inlineTags = new Map([
  ["bold", "strong"],
  ["italic", "em"],
  ["strike", "s"],
  ["underline", "u"],
  ["code", "code"],
]);
const blockTags = new Map([
  ["paragraph", "p"],
  ["blockquote", "blockquote"],
  ["bulletList", "ul"],
  ["orderedList", "ol"],
  ["listItem", "li"],
]);

function safeHref(value: unknown): string | undefined {
  if (typeof value !== "string" || !URL.canParse(value)) return;
  const url = new URL(value);
  if (["https:", "http:", "mailto:"].includes(url.protocol)) return url.href;
}

// Render both MIME alternatives from the frozen document. Never pass editor attributes to the MIME composer.
export function renderDraftBody(body: DraftContent["body"]) {
  function render(node: EditorNode): { text: string; html: string } {
    if (node.type === "hardBreak") return { text: "\n", html: "<br>" };
    if (node.type === "horizontalRule") return { text: "---\n", html: "<hr>" };
    if (node.type === "text") {
      const label = node.text ?? "";
      let html = escapeHtml(label);
      let href: string | undefined;
      for (const mark of node.marks ?? []) {
        if (mark.type === "link") href ??= safeHref(mark.attrs?.href);
        const tag = inlineTags.get(mark.type);
        if (tag) html = `<${tag}>${html}</${tag}>`;
      }
      return {
        text: href && href !== label ? `${label} <${href}>` : label,
        html: href ? `<a href="${escapeHtml(href)}">${html}</a>` : html,
      };
    }
    const children = node.content?.map(render) ?? [];
    const text = children.map((child) => child.text).join("");
    const html = children.map((child) => child.html).join("");
    if (node.type === "codeBlock") return { text: text + "\n", html: `<pre><code>${html}</code></pre>` };
    const level = node.attrs?.level;
    const tag =
      node.type === "heading"
        ? `h${typeof level === "number" && [1, 2, 3, 4, 5, 6].includes(level) ? level : 1}`
        : blockTags.get(node.type);
    if (!tag) return { text, html };
    const line = node.type === "listItem" ? "- " + text : text;
    return {
      text: line.endsWith("\n") && node.type !== "paragraph" ? line : line + "\n",
      html: `<${tag}>${html}</${tag}>`,
    };
  }
  return render(body);
}
