import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { CompactMarkdownReader } from "./index";

test("article styling applies to the plain and rich reader roots while the default stays compact", () => {
  const articleClass = 'class="ok-root editor-ok-compact-view editor-ok-compact-view-article"';
  const renderFallback = ({ className, value }: { className: string; value: string }) => (
    <div className={`ok-root ${className}`}>{value}</div>
  );

  const plain = renderToStaticMarkup(<CompactMarkdownReader id="plain" value="普通段落。" variant="article" />);
  expect(plain).toContain(articleClass);
  expect(plain).toContain("data-compact-paragraphs");
  expect(
    renderToStaticMarkup(
      <CompactMarkdownReader id="rich" value="**Rich text**" variant="article" renderFallback={renderFallback} />,
    ),
  ).toContain(articleClass);
  expect(renderToStaticMarkup(<CompactMarkdownReader id="default" value="普通段落。" />)).toContain(
    'class="ok-root editor-ok-compact-view"',
  );
});

test("embedded layout applies to the plain projection and the rich fallback", () => {
  const renderFallback = ({ className, value }: { className: string; value: string }) => (
    <div className={className}>{value}</div>
  );
  const plain = renderToStaticMarkup(
    <CompactMarkdownReader id="plain" value={"第一段。\n\n第二段。"} variant="embedded" />,
  );
  expect(plain).toContain('class="ok-root editor-ok-compact-view editor-ok-compact-view-embedded"');
  expect(plain).toContain("<p>第一段。</p><p>第二段。</p>");

  const rich = renderToStaticMarkup(
    <CompactMarkdownReader
      id="rich"
      value="参照 [[首页文案.md]]。"
      variant="embedded"
      renderFallback={renderFallback}
    />,
  );
  expect(rich).toContain('class="editor-ok-compact-view editor-ok-compact-view-embedded"');
  expect(rich).not.toContain("data-compact-paragraphs");
});
