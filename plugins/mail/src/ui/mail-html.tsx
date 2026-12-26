import { Disclosure } from "@huhu/ui/controls";
import { createElement, Fragment, type ReactNode } from "react";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { isMailBodyElement, mailTextBreaks, remoteImageUrl, type MailHtmlNode } from "../shared/mail-html-tree.js";

const containers = new Set([
  "a",
  "b",
  "blockquote",
  "br",
  "code",
  "dd",
  "div",
  "dl",
  "dt",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "li",
  "ol",
  "p",
  "pre",
  "s",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tfoot",
  "tr",
  "u",
  "ul",
]);
function externalLink(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ["https:", "http:", "mailto:"].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

function safeAttributes(node: DefaultTreeAdapterTypes.Element) {
  const result: { dir?: string; colSpan?: number; rowSpan?: number } = {};
  const cell = node.tagName === "td" || node.tagName === "th";
  for (const { name, value } of node.attrs) {
    if (name === "dir" && /^(auto|ltr|rtl)$/i.test(value)) result.dir = value.toLowerCase();
    if (!cell || !/^\d{1,4}$/.test(value)) continue;
    const span = Number(value);
    if (span > 1000) continue;
    if (name === "colspan" && span > 0) result.colSpan = span;
    if (name === "rowspan") result.rowSpan = span;
  }
  return result;
}

function isReplyHistory(node: DefaultTreeAdapterTypes.Element) {
  if (
    node.attrs.some(
      ({ name, value }) =>
        (name === "type" && value.toLowerCase() === "cite") ||
        (name === "class" && /(?:^|\s)gmail_quote(?:\s|$)/.test(value)),
    )
  )
    return true;
  const first = node.childNodes[0];
  return first && "value" in first && /^\s*On .{1,160}(?:wrote:|\d{1,2}:\d{2}\b)/i.test(first.value.slice(0, 200));
}

export function prepareMailHtml(
  html: string,
  link: (href: string, children: ReactNode) => ReactNode,
  images?: ReadonlyMap<string, string>,
) {
  // This parser builds a data tree without a browser document or any resource loading.
  const fragment = parseFragment(html);
  const text: string[] = [];
  let blockedImages = false;
  let canLoadImages = false;
  let count = 0;
  function render(node: MailHtmlNode, key: number, depth: number): ReactNode {
    if (++count > 12_000 || depth > 64) return null;
    if ("value" in node) {
      text.push(node.value);
      return node.value;
    }
    if (!isMailBodyElement(node)) return null;
    if (node.tagName === "img") {
      blockedImages ||= node.attrs.some(({ name }) => name === "src" || name === "srcset");
      const url = remoteImageUrl(node);
      canLoadImages ||= !!url;
      const alt = node.attrs.find(({ name }) => name === "alt")?.value;
      if (alt) text.push(alt);
      const image = url && images?.get(url);
      if (image) return <img key={key} src={image} alt={alt ?? ""} />;
      return alt ?? null;
    }
    const children = node.childNodes.map((child, index) => render(child, index, depth + 1));
    if (mailTextBreaks.has(node.tagName)) text.push("\n");
    if (node.tagName === "a") {
      const href = externalLink(node.attrs.find(({ name }) => name === "href")?.value);
      return createElement(Fragment, { key }, href ? link(href, children) : children);
    }
    if (node.tagName === "blockquote" && isReplyHistory(node)) {
      return (
        <Disclosure key={key} label="引用">
          <blockquote {...safeAttributes(node)}>{children}</blockquote>
        </Disclosure>
      );
    }
    if (node.tagName === "br" || node.tagName === "hr") return createElement(node.tagName, { key });
    if (!containers.has(node.tagName)) return createElement(Fragment, { key }, children);
    return createElement(node.tagName, { key, ...safeAttributes(node) }, children);
  }
  const content = fragment.childNodes.map((node, index) => render(node, index, 0));
  return { content, text: text.join("").trim(), blockedImages, canLoadImages };
}
