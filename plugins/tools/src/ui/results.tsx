import { Button, CopyFeedbackButton, Disclosure, Select } from "@huhu/ui";
import { host } from "@huhu/workbench";
import { ChevronLeft, ChevronRight, Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import type { Recognition, WebResults } from "../engine/descriptors.js";
import { website } from "../shared.js";

function Copy({ label, value }: { label: string; value: string | (() => string) }) {
  return <CopyFeedbackButton label={label} text={label} value={value} writeText={host()?.copyText} />;
}

export function Pages({ result, name }: { result: Recognition; name: string }) {
  const [index, select] = useState(0);
  const current = result.pages[index]!;
  const truncated = result.pages.filter((page) => page.finish_reason === "length");
  const full = () => result.pages.map((page) => page.text).join("\n\n");
  const [saveError, setSaveError] = useState(false);
  function download() {
    setSaveError(false);
    const desktop = host();
    if (desktop) {
      void desktop.saveTextFile(name + ".txt", full()).catch(() => setSaveError(true));
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([full()], { type: "text/plain;charset=utf-8" }));
    a.download = name + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <section className="hu-card" aria-label="识别结果">
      <div className="tools-fields">
        <div className="tools-line">
          <strong className="tools-name" title={name}>
            {name}
          </strong>
          <span className="small muted">共 {result.page_count} 页</span>
          <Copy label="复制全文" value={full} />
          <Button icon={Download} onClick={download}>
            下载 TXT
          </Button>
        </div>
        {saveError && <p role="alert">保存失败，请重试或复制全文。</p>}
        {truncated.length > 0 && (
          <p role="status" className="tools-warning">
            {truncated.length} 页达到输出上限，文字不完整。请核对标为“截断”的页面。
          </p>
        )}
        <div className="tools-line">
          <Button aria-label="上一页" icon={ChevronLeft} disabled={index === 0} onClick={() => select(index - 1)} />
          <div className="tools-page-picker">
            <Select aria-label="查看页码" value={index} onChange={(event) => select(Number(event.currentTarget.value))}>
              {result.pages.map((page) => (
                <option key={page.index} value={page.index}>
                  第 {page.index + 1} 页{page.finish_reason === "length" ? " · 截断" : ""}
                </option>
              ))}
            </Select>
          </div>
          <Button
            aria-label="下一页"
            icon={ChevronRight}
            disabled={index + 1 === result.page_count}
            onClick={() => select(index + 1)}
          />
          <Copy key={index} label="复制本页" value={current.text} />
        </div>
        <pre className="tools-text" key={index} tabIndex={0} aria-label={`第 ${index + 1} 页原文`}>
          {current.text || "本页未识别到文字。"}
        </pre>
        <small className="muted">识别编号 {result.id}</small>
      </div>
    </section>
  );
}

function Source({ title, url }: { title: string; url: string }) {
  const link = website(url);
  const [error, setError] = useState(false);
  if (!link) return <strong>{title || url}</strong>;
  const open = host()?.openExternal;
  return (
    <>
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        title={link.href}
        onClick={(event) => {
          if (!open) return;
          event.preventDefault();
          setError(false);
          void open(link.href).then(
            (opened) => setError(!opened),
            () => setError(true),
          );
        }}
      >
        {title || link.hostname} <ExternalLink size={14} aria-hidden />
      </a>
      {error && <span role="alert">无法打开链接，请复制网址。</span>}
    </>
  );
}

export function Matches({ result, query }: { result: WebResults; query: string }) {
  return (
    <section className="hu-card" aria-label="网页搜索结果">
      <div className="tools-line">
        <strong className="tools-name" title={query}>
          {query}
        </strong>
        <span className="small muted">{result.results.length} 条结果</span>
      </div>
      {!result.results.length && <p>没有匹配的网页。可减少关键词或放宽站点限制。</p>}
      {result.results.map((hit, i) => {
        const link = website(hit.url);
        return (
          <article className="tools-hit" key={i}>
            <div className="tools-line">
              <span className="tools-name small muted" title={hit.url}>
                {i + 1} · {[hit.site_name, link?.hostname, hit.date?.slice(0, 10)].filter(Boolean).join(" · ")}
              </span>
              {link && <Copy label="复制网址" value={link.href} />}
            </div>
            <Source title={hit.title} url={hit.url} />
            <p>{hit.snippet}</p>
            {hit.summary && hit.summary !== hit.snippet && (
              <Disclosure label="详细摘要">
                <p>{hit.summary}</p>
              </Disclosure>
            )}
            {hit.content && (
              <Disclosure label="网页正文">
                <Copy label="复制正文" value={hit.content} />
                <pre className="tools-text" tabIndex={0}>
                  {hit.content}
                </pre>
              </Disclosure>
            )}
          </article>
        );
      })}
    </section>
  );
}
