import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import manifest from "../package.json" with { type: "json" };

test("a fresh CLI process loads the real client without the HTTP server, MCP SDK or file watcher", async () => {
  const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
  const entry = new URL("../src/main.ts", import.meta.url).href;
  const source = [
    'import { registerHooks } from "node:module";',
    "const loaded = new Set();",
    "registerHooks({ load(url, context, next) {",
    "  if (url.startsWith('file:')) loaded.add(new URL(url).pathname);",
    "  return next(url, context);",
    "} });",
    "const { run } = await import(process.argv[1]);",
    "const output = [];",
    "const code = await run(['--version'], { out: s => output.push(s), err: () => {} });",
    "const has = (path) => [...loaded].some((file) => file.includes(path));",
    "console.log(JSON.stringify({ code, output,",
    "  client: has('/apps/cli/src/connect.ts'),",
    "  server: has('/kernel/src/server/http-app.ts'),",
    "  sdk: has('/@modelcontextprotocol/sdk/'),",
    "  watcher: has('/@parcel/watcher/'),",
    "}));",
  ].join("\n");
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ["--import", tsx, "--input-type=module", "-e", source, entry],
    { timeout: 15_000 },
  );
  expect(JSON.parse(stdout)).toEqual({
    code: 0,
    output: [manifest.version],
    client: true,
    server: false,
    sdk: false,
    watcher: false,
  });
}, 30_000);
