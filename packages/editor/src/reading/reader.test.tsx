import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { CompactMarkdownReader } from "./index";

test("article styling applies to the plain and rich reader roots while the default stays compact", () => {
  const articleClass = 'class="ok-root editor-ok-compact-view editor-ok-compact-view-article"';
  const renderFallback = ({ className, value }: { className: string; value: string }) => <div className={`ok-root ${className}`}>{value}</div>;

  const plain = renderToStaticMarkup(<CompactMarkdownReader id="plain" value="普通段落。" variant="article" />);
  expect(plain).toContain(articleClass);
  expect(plain).toContain("data-compact-paragraphs");
  expect(renderToStaticMarkup(<CompactMarkdownReader id="rich" value="**Rich text**" variant="article" renderFallback={renderFallback} />)).toContain(articleClass);
  expect(renderToStaticMarkup(<CompactMarkdownReader id="default" value="普通段落。" />)).toContain('class="ok-root editor-ok-compact-view"');
});
