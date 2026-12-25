// Prepare a private copy of an existing unpackaged Electron build. The original
// bundle and the production inputs never change.
import { cpSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

if (process.argv.length !== 4)
  throw new Error("Usage: node prepare-date-segment-options.mjs <apps/desktop> <new diagnostic directory>");
const [, , sourceArg, directoryArg] = process.argv;
if (sourceArg === undefined || directoryArg === undefined) throw new Error("Missing diagnostic directory arguments");
const source = path.resolve(sourceArg);
const directory = path.resolve(directoryArg);
const assets = "out/renderer/assets";
const hook = "() => state.dateFormatter.resolvedOptions(), [state.dateFormatter]";
const files = readdirSync(path.join(source, assets)).filter(
  (name) => name.endsWith(".js") && readFileSync(path.join(source, assets, name), "utf8").includes(hook),
);
if (files.length !== 1) throw new Error("Expected one production useDateSegment chunk; found " + files.join(", "));
const [chunkFile] = files;
if (chunkFile === undefined) throw new Error("Missing unique production useDateSegment chunk");
const chunk = path.join(assets, chunkFile);
const original = readFileSync(path.join(source, chunk), "utf8");
if (original.split(hook).length !== 2) throw new Error("Expected a unique segment memo");
const replacement = `() => {
    const formatter = state.dateFormatter;
    const sample = globalThis.__dateSegmentOptions;
    if (!sample) return formatter.resolvedOptions();
    sample.reads++;
    if (sample.reuse && sample.options.has(formatter)) return sample.options.get(formatter);
    sample.calls++;
    const options = formatter.resolvedOptions();
    if (sample.reuse) sample.options.set(formatter, options);
    return options;
  }, [state.dateFormatter]`;

mkdirSync(directory);
const shadow = path.join(directory, "apps/desktop");
mkdirSync(shadow, { recursive: true });
cpSync(path.join(source, "out"), path.join(shadow, "out"), { recursive: true, verbatimSymlinks: true });
cpSync(path.join(source, "package.json"), path.join(shadow, "package.json"));
for (const dep of ["node_modules", "resources"]) symlinkSync(path.join(source, dep), path.join(shadow, dep), "dir");
symlinkSync(path.resolve(source, "../../examples"), path.join(directory, "examples"), "dir");
const privateChunk = path.join(shadow, chunk);
if (!realpathSync(privateChunk).startsWith(realpathSync(shadow) + path.sep))
  throw new Error("Expected a private renderer chunk");
writeFileSync(
  privateChunk,
  original.replace(hook, () => replacement),
);
writeFileSync(
  path.join(directory, "playwright.config.mjs"),
  `export default {
  testDir: ${JSON.stringify(import.meta.dirname)}, testMatch: 'date-segment-options.probe.ts',
  workers: 1, timeout: 180000, reporter: 'list'
};\n`,
);
console.log(
  JSON.stringify({ shadow, chunk, build: JSON.parse(readFileSync(path.join(shadow, "out/build-info.json"), "utf8")) }),
);
