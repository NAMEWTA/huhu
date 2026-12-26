import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { transformWithOxc, type Plugin } from "vite";
import { APPEARANCE_DENSITIES, DEFAULT_DENSITY, DEFAULT_THEME, THEME_IDS } from "../packages/contracts/src/settings.js";

const appearancePath = "/appearance-init.js";
const reactPreamblePath = "/huhu-react-preamble.js";
const marker = "<!-- huhu-first-paint -->";

/** Compile the shared tiny pure rules into a blocking classic script, not a second renderer build. */
export async function firstPaintScript(workspaceRoot: string): Promise<string> {
  const file = path.resolve(workspaceRoot, "packages/ui/src/appearance-rules.ts");
  const rules = readFileSync(file, "utf8").replace(/^export (?=(?:type|interface|function) )/gm, "");
  const options = {
    themes: THEME_IDS,
    defaultTheme: DEFAULT_THEME,
    densities: APPEARANCE_DENSITIES,
    defaultDensity: DEFAULT_DENSITY,
  };
  const source = `(() => {\n${rules}\ncreateAppearanceRules(${JSON.stringify(options)}).initialAppearance(document.documentElement, window);\n})();`;
  return (await transformWithOxc(source, file, { lang: "ts", sourcemap: false })).code;
}

export function rendererFirstPaint(workspaceRoot: string): Plugin {
  let preamble = "";
  return {
    name: "huhu-renderer-first-paint",
    enforce: "post",
    async buildStart() {
      if (this.environment.config.command === "build")
        this.emitFile({
          type: "asset",
          fileName: appearancePath.slice(1),
          source: await firstPaintScript(workspaceRoot),
        });
    },
    configureServer(server) {
      preamble = react.preambleCode.replace("__BASE__", "/");
      server.middlewares.use(async (req, res, next) => {
        const name = req.url?.split("?", 1)[0];
        if ((name !== appearancePath && name !== reactPreamblePath) || (req.method !== "GET" && req.method !== "HEAD"))
          return next();
        try {
          const source = name === appearancePath ? await firstPaintScript(workspaceRoot) : preamble;
          res.setHeader("Content-Type", "text/javascript; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(req.method === "HEAD" ? undefined : source);
        } catch (error) {
          next(error);
        }
      });
    },
    transformIndexHtml: {
      order: "post",
      handler(html) {
        if (!html.includes(marker)) throw new Error("Missing renderer first-paint marker");
        // React's known, developer-owned dev preamble must not weaken either HTML CSP.
        if (preamble)
          html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (tag, attrs: string, body: string) =>
            body.trim() === preamble.trim() && !/\bsrc=/.test(attrs)
              ? `<script type="module" src="${reactPreamblePath}"></script>`
              : tag,
          );
        html = html.replace(marker, `<script src="${appearancePath}"></script>`);
        if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(html)) throw new Error("Inline renderer script is not allowed");
        return html;
      },
    },
  };
}
