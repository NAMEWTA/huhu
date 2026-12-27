import { resolve } from "node:path";
import { build, normalizePath, type Plugin } from "vite";
import { expect, test } from "vitest";
import { workbenchViteOptions } from "../../../scripts/workbench-vite-options.js";
import { fixtureChunks } from "./fixtures/vite-fixture-output.mjs";

const root = resolve(import.meta.dirname, "../../..");
const editorRoot = normalizePath(resolve(root, "packages/editor/src"));
const app = editorRoot + "/vendor/open-knowledge/app/src";
const entry = app + "/catalog-test-entry.tsx";
const later = app + "/catalog-test-panel.tsx";
const en = app + "/locales/en/messages.po";
const zh = app + "/locales/zh-Hans/messages.po?lingui";
const dictionary = (language: string) => ({
  "explicit.label": [language, ["user"]],
  "later.panel": [language, ["n", "plural", { one: ["one"], other: ["#"] }]],
  "later.jsx": [language, " Button"],
  "unused.upstream": [language, " GitHub clone"],
});

// Real Babel macros, both real locale owners, and the same minifier as the
// renderer. The fixture replaces only the entry points and compiler data.
async function emitted(extra = "", compiler: "fixture" | "changed" | "official" = "fixture") {
  const options = workbenchViteOptions(root);
  const plugins = (await Promise.all(options.plugins ?? []))
    .flat(2)
    .filter(
      (p): p is Plugin =>
        !!p &&
        typeof p === "object" &&
        "name" in p &&
        (["@rolldown/plugin-babel", "huhu-editor-catalog-keyspace"].includes(p.name) ||
          (compiler === "official" && p.name.startsWith("vite-plugin-lingui-"))),
    );
  const fixture: Plugin = {
    name: "catalog-test-input",
    enforce: "pre",
    resolveId(id) {
      if (id === entry || id === later) return id;
    },
    load(id) {
      if (id === entry)
        return `
          import { t } from "@lingui/core/macro";
          export { useEditorLanguage } from "${editorRoot}/host/use-editor-language.ts";
          export function visible(user) { return t({id:"explicit.label", message:"Hello {user}", values:{user}}); }
          export const open = () => import("${later}");
        `;
      if (id === later)
        return `
          import { Trans, useLingui } from "@lingui/react/macro";
          export function Panel() {
            const { t } = useLingui();
            return <button title={t({id:"later.panel", message:"Panel"})}><Trans id="later.jsx">Open</Trans></button>;
          }
          ${extra}
        `;
      if (compiler === "official" || (id !== en && id !== zh)) return;
      const messages = dictionary(id === en ? "English" : "中文");
      return compiler === "changed" && id === zh
        ? "export const messages=" + JSON.stringify(messages)
        : "export const messages=JSON.parse(" + JSON.stringify(JSON.stringify(messages)) + ");";
    },
  };
  const chunks = fixtureChunks(
    await build({
      root,
      configFile: false,
      envDir: false,
      publicDir: false,
      logLevel: "silent",
      resolve: options.resolve ?? {},
      plugins: [fixture, ...plugins],
      build: {
        write: false,
        minify: true,
        modulePreload: false,
        reportCompressedSize: false,
        rolldownOptions: { input: entry, preserveEntrySignatures: "strict" },
      },
    }),
  );
  async function read(id: string) {
    const chunk = chunks.find((c) => c.moduleIds.includes(id));
    if (!chunk || chunk.imports.length) throw Error("expected a standalone compiled fixture catalog");
    const url = "data:text/javascript;base64," + Buffer.from(chunk.code).toString("base64");
    return (await import(/* @vite-ignore */ url)).messages;
  }
  return { english: await read(en), chinese: await read(zh) };
}

test("the first chosen catalog includes static descriptions from every lazy panel and preserves ICU data", async () => {
  const result = await emitted();
  for (const [actual, language] of [
    [result.english, "English"],
    [result.chinese, "中文"],
  ] as const) {
    const full = dictionary(language);
    expect(actual).toEqual({
      "explicit.label": full["explicit.label"],
      "later.panel": full["later.panel"],
      "later.jsx": full["later.jsx"],
    });
  }
}, 30_000);

test.each([
  ["escaped dependency", "export function useTranslate() { const { t } = useLingui(); return [t]; }"],
  [
    "local effect",
    `function useEffect(callback, list) { callback(list[0]); }
   export function useTranslate(id) { const { t } = useLingui(); useEffect(read => read(id), [t]); }`,
  ],
  ["computed descriptor", 'import {t} from "@lingui/core/macro"; export const read = input => t(input);'],
  ["computed ID", 'import {t} from "@lingui/core/macro"; export const read = id => t({id, message:"Title"});'],
  ["escaped hook", "export function useTranslate() { const { t } = useLingui(); return t; }"],
  ["runtime lookup", 'import {i18n} from "@lingui/core"; export const read = input => i18n._(input);'],
  [
    "dictionary enumeration",
    'import {i18n} from "@lingui/core"; export const read = () => Object.keys(i18n.messages);',
  ],
  [
    "relative host lookup",
    'import {i18n} from "../../../../host/hosted-editor-locale"; export const read = id => i18n._(id);',
  ],
  [
    "shadowed provider",
    `import {i18n} from "@lingui/core";
     function I18nProvider({i18n: api, id}) { return api._(id); }
     export const Lookup = ({id}) => <I18nProvider i18n={i18n} id={id}/>;`,
  ],
  ["runtime re-export", 'export {i18n} from "@lingui/core";'],
  ["direct catalog access", 'export const read = () => import("./locales/en/messages.po");'],
  ["changed compiler output", ""],
])(
  "%s in a deferred module preserves both full catalogs",
  async (_, extra) => {
    expect(await emitted(extra, extra === "" ? "changed" : "fixture")).toEqual({
      english: dictionary("English"),
      chinese: dictionary("中文"),
    });
  },
  30_000,
);

test("a deferred editor can track its translator as a React effect dependency", async () => {
  const result = await emitted(`
    import { useEffect as watch } from "react";
    export function useLabel(visible) {
      const { t } = useLingui();
      watch(() => { if (visible) document.title = t({id:"later.panel",message:"Panel"}); }, [visible, t]);
    }
  `);
  for (const catalog of [result.english, result.chinese]) {
    expect(Object.keys(catalog).sort()).toEqual(["explicit.label", "later.jsx", "later.panel"]);
  }
}, 30_000);

test("automatic IDs from a lazy panel select the corresponding entries in both real PO files", async () => {
  const { english, chinese } = await emitted(
    `
    import { useEffect } from "react";
    import { msg } from "@lingui/core/macro";
    export const plain = msg\`Plain text\`;
    export function useError() {
      const { t } = useLingui();
      useEffect(() => { document.title = t\`parse error\`; }, [t]);
    }
  `,
    "official",
  );
  expect(Object.keys(english)).toEqual(Object.keys(chinese));
  expect(
    Object.keys(english)
      .map((id) => [english[id], chinese[id]])
      .sort(),
  ).toEqual([
    [["Plain text"], ["纯文本"]],
    [["parse error"], ["解析错误"]],
  ]);
}, 30_000);
