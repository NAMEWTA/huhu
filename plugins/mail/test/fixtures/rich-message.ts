import { expect } from "vitest";

export const richBody = {
  type: "doc" as const,
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "frozen body", marks: [{ type: "bold" }] },
        {
          type: "text",
          text: " <docs> ",
          marks: [{ type: "link", attrs: { href: "https://example.org/help?a=1&b=2", onclick: "bad()" } }],
        },
        ...["javascript:bad()", "data:text/html,bad", "file:///private"].map((href) => ({
          type: "text",
          text: "blocked",
          marks: [{ type: "link", attrs: { href } }],
        })),
        { type: "image", attrs: { src: "https://tracking.invalid/" } },
      ],
    },
  ],
};

export function expectRichMessage(wire: string) {
  expect(wire).toContain("multipart/alternative");
  const parts = wire
    .replace(/=\r?\n/g, "")
    .replaceAll("=3D", "=")
    .split(/\r?\n--[^\r\n]+\r?\n/);
  const plain = parts.find((part) => /Content-Type: text\/plain/i.test(part));
  const html = parts.find((part) => /Content-Type: text\/html/i.test(part));
  expect(plain).toContain("frozen body <docs>  <https://example.org/help?a=1&b=2>");
  expect(html).toContain(
    '<strong>frozen body</strong><a href="https://example.org/help?a=1&amp;b=2"> &lt;docs&gt; </a>blockedblockedblocked',
  );
  expect(wire).not.toMatch(/javascript:|data:text|file:\/\/|onclick|tracking\.invalid/);
}
