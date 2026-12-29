import { Banner, Button, ChoiceSwitch, PageHead, Segmented, Select } from "@huhu/ui";
import { CapabilityError, useEngine, type EngineClient } from "@huhu/workbench";
import { FileUp, ScanText, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Recognition, WebResults } from "../engine/descriptors.js";
import { apiKeyPattern, fileProblem, formats, validQuery, type Purpose } from "../shared.js";
import { upload } from "./requests.js";
import { Matches, Pages } from "./results.js";
import "./tools.css";

const tabs = [
  { value: "ocr", label: "OCR 文字识别", icon: ScanText },
  { value: "search", label: "WebSearch", icon: Search },
] as const;
type Tool = (typeof tabs)[number]["value"];

export function ToolsModule() {
  const engine = useEngine();
  return (
    <div className="hu-module-layout" data-testid="tools-module">
      <div className="hu-view-content">
        <PageHead title="工具" />
        <div className="hu-scroll hu-page-gutter">
          {engine.endpoint.host.kind === "browser" && window.isSecureContext === false ? (
            <Banner tone="danger">请通过 HTTPS、本机回环地址或 HUHU 桌面端使用工具，以免明文传输密钥和文件。</Banner>
          ) : (
            <Workspace key={engine.connectionGeneration} engine={engine} />
          )}
        </div>
      </div>
    </div>
  );
}

function Workspace({ engine }: { engine: EngineClient }) {
  const keyField = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const [tab, setTab] = useState<Tool>("ocr");
  const [file, setFile] = useState<File>();
  const [purpose, setPurpose] = useState<Purpose>("text_recognition");
  const [ocr, setOcr] = useState<{ name: string; result: Recognition }>();
  const [query, setQuery] = useState("");
  const [count, setCount] = useState("10");
  const [content, setContent] = useState(false);
  const [matches, setMatches] = useState<{ query: string; result: WebResults }>();
  const [issue, setIssue] = useState("");
  const [status, setStatus] = useState("");
  const busy = !!status;
  const scan = tab === "ocr";
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );

  function choose(next?: File) {
    const problem = next && fileProblem(next.name, next.size);
    setIssue(problem ?? "");
    setFile(problem ? undefined : next);
    setOcr(undefined);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (active.current) return;
    const apiKey = keyField.current?.value.trim() ?? "";
    if (!apiKeyPattern.test(apiKey)) {
      keyField.current?.focus();
      return setIssue("请输入有效的 DeepSeek API Key。");
    }
    if (scan && !file) return setIssue("请先选择要识别的文件。");
    if (!scan && !validQuery(query)) return setIssue("请输入 1 至 10,000 个字符的搜索词，不能全为空白。");
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    let sent = false;
    setIssue("");
    try {
      if (scan && file) {
        setOcr(undefined);
        setStatus("正在准备文件…");
        const result = await upload(
          engine,
          file,
          purpose,
          apiKey,
          signal,
          (size) => setStatus(`正在传至引擎 ${Math.floor((size / file.size) * 100)}%`),
          () => {
            sent = true;
            setStatus("已提交至 DeepSeek，正在识别…");
          },
        );
        if (!signal.aborted) setOcr({ name: file.name, result });
      } else {
        setMatches(undefined);
        sent = true;
        setStatus("正在搜索网页…");
        const result = await engine.call<WebResults>(
          "tools.webSearch.query",
          {
            apiKey,
            query,
            count: Number(count),
            need_content: content,
          },
          { write: true, signal },
        );
        if (!signal.aborted) setMatches({ query, result });
      }
    } catch (error) {
      if (error instanceof CapabilityError && !signal.aborted && !error.details?.outcome) setIssue(error.message);
      else
        setIssue(
          sent
            ? "已停止等待。DeepSeek 可能仍在处理并计费，请先核对用量再决定是否重新提交。"
            : "文件准备中断，未向 DeepSeek 提交。请重新选择文件。",
        );
    } finally {
      active.current = null;
      setStatus("");
    }
  }

  return (
    <div className="hu-stack tools-workspace">
      <div className="tools-line">
        <Segmented<Tool>
          label="选择工具"
          options={tabs}
          value={tab}
          onChange={(next) => {
            if (!busy) {
              setTab(next);
              setIssue("");
            }
          }}
        />
      </div>
      <section className="hu-card tools-fields" aria-label="DeepSeek 工具">
        <div className="tools-line">
          <label className="hu-field tools-grow">
            <span className="hu-field-label">DeepSeek API Key</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              ref={keyField}
              placeholder="两项工具共用，关闭工具页后清除"
              disabled={busy}
            />
          </label>
          <Button
            icon={X}
            disabled={busy}
            onClick={() => {
              if (keyField.current) {
                keyField.current.value = "";
                keyField.current.focus();
              }
              setIssue("");
            }}
          >
            清除密钥
          </Button>
        </div>
        {scan ? (
          <form className="tools-fields tools-part" onSubmit={submit}>
            <div className="tools-line">
              <input
                type="file"
                hidden
                ref={picker}
                accept={formats.join(",")}
                aria-label="待识别文件"
                onChange={(event) => {
                  const next = event.target.files?.[0];
                  event.target.value = "";
                  if (next) choose(next);
                }}
              />
              <Button icon={FileUp} onClick={() => picker.current?.click()} disabled={busy}>
                {file ? "更换文件" : "选择文件"}
              </Button>
              <span className="tools-name" title={file?.name}>
                {file?.name ?? "未选择文件"}
              </span>
              {file && (
                <>
                  <span className="small muted">{(file.size / 1024 / 1024).toFixed(2)} MiB</span>
                  <Button variant="ghost" disabled={busy} onClick={() => choose()}>
                    移除
                  </Button>
                </>
              )}
            </div>
            <span className="small muted">
              PDF、Word、PowerPoint、PNG、JPEG、WebP、GIF、BMP、TIFF · 单个文件最多 100 MiB、1,000 页
            </span>
            <div className="tools-line">
              <label className="hu-field">
                <span className="hu-field-label">识别模式</span>
                <Select
                  value={purpose}
                  disabled={busy}
                  onChange={(event) => {
                    setPurpose(event.currentTarget.value as Purpose);
                    setOcr(undefined);
                  }}
                >
                  <option value="text_recognition">文字识别</option>
                  <option value="rich_layout_recognition">版面识别</option>
                </Select>
              </label>
              <span className="tools-help small muted">
                {purpose === "text_recognition"
                  ? "无图 Word 和 PowerPoint 直接提取文字，其他文件逐页识别。"
                  : "所有文件逐页识别，保留版面标记和位置坐标。"}
              </span>
            </div>
            <div className="tools-line">
              <span className="tools-help small muted">提交会把文件上传到 DeepSeek 并按页计费。断开后仍可能计费。</span>
              <Button type="submit" icon={ScanText} variant="primary" loading={busy}>
                上传并识别
              </Button>
            </div>
          </form>
        ) : (
          <form className="tools-fields tools-part" role="search" onSubmit={submit}>
            <label className="hu-field">
              <span className="hu-field-label">网页搜索</span>
              <input
                type="search"
                value={query}
                required
                disabled={busy}
                autoComplete="off"
                placeholder="输入关键词，例如 site:deepseek.com OCR"
                onChange={(event) => {
                  setQuery(event.currentTarget.value);
                  setIssue("");
                }}
              />
            </label>
            <div className="tools-line">
              <label className="hu-field tools-count" data-layout="inline">
                <span className="hu-field-label">返回条数</span>
                <input
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  required
                  value={count}
                  disabled={busy}
                  onChange={(event) => setCount(event.currentTarget.value)}
                />
              </label>
              <div className="tools-line">
                获取网页正文
                <ChoiceSwitch label="获取网页正文" checked={content} disabled={busy} onChange={setContent} />
              </div>
            </div>
            <div className="tools-line">
              <span className="tools-help small muted">搜索词将发送至 DeepSeek，调用可能产生费用。</span>
              <Button type="submit" variant="primary" icon={Search} loading={busy}>
                搜索网页
              </Button>
            </div>
          </form>
        )}
        {busy && (
          <div className="tools-line">
            <span className="tools-help" role="status">
              {status}
            </span>
            <Button onClick={() => active.current?.abort()}>停止等待</Button>
          </div>
        )}
        {issue && (
          <div role="alert">
            <Banner tone="danger">{issue}</Banner>
          </div>
        )}
      </section>
      {scan && ocr && <Pages result={ocr.result} name={ocr.name} />}
      {!scan && matches && <Matches result={matches.result} query={matches.query} />}
    </div>
  );
}
