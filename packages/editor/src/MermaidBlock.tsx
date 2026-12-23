import { useEffect, useId, useState } from "react";

let loaded: Promise<typeof import("mermaid").default> | null = null;
/** Mermaid 较大：第一次遇到 mermaid 代码块时才加载；securityLevel=strict（图里的 HTML / 脚本被消毒，点击事件被禁用）。 */
function mermaidLib(): Promise<typeof import("mermaid").default> {
  loaded ??= import("mermaid").then((m) => m.default);
  return loaded;
}

// Mermaid has a process-wide configuration. Keep configuration and rendering in the same queue.
let rendering = Promise.resolve();
let configured: ReturnType<typeof currentMode> | undefined;

/** 图表主题跟随界面明暗（data-mode 由 AppearanceController 维护，外观变化时派发 huhu:appearance-changed）。 */
const currentMode = (): "default" | "dark" =>
  document.documentElement.dataset["mode"] === "dark" ? "dark" : "default";

/** 阅读模式里的 ```mermaid 代码块 → 图表；解析错误显示在图的位置，不影响其余内容，源码仍可见。 */
export function MermaidBlock({ source }: { source: string }) {
  const id = `mmd-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState(currentMode());
  useEffect(() => {
    const on = () => setTheme(currentMode());
    window.addEventListener("huhu:appearance-changed", on);
    return () => window.removeEventListener("huhu:appearance-changed", on);
  }, []);
  useEffect(() => {
    let alive = true;
    setSvg(null);
    setError(null);
    rendering = rendering
      .then(async () => {
        if (!alive) return;
        const m = await mermaidLib();
        if (!alive) return;
        if (configured !== theme) {
          m.initialize({ startOnLoad: false, securityLevel: "strict", theme });
          configured = theme;
        }
        const container = document.createElement("div");
        container.style.visibility = "hidden";
        container.style.position = "absolute";
        document.body.append(container);
        try {
          const result = await m.render(id, source, container);
          if (alive) setSvg(result.svg);
        } finally {
          container.remove();
        }
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, [id, source, theme]);
  if (error) {
    return (
      <div className="hu-mermaid hu-mermaid-error" role="alert" data-testid="mermaid-error">
        <p>Mermaid 图表有错误：{error.split("\n")[0]}</p>
        <pre>
          <code>{source}</code>
        </pre>
      </div>
    );
  }
  return svg ? (
    <div className="hu-mermaid" data-testid="mermaid-diagram" dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <div className="hu-mermaid hu-mermaid-loading">正在渲染图表…</div>
  );
}
