import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

// Interactive launches keep the command name. A controlled HOME has no Volta
// installation, so bind the package entry before switching to the private home.
export function controlledEntry(binary: string, provider: "codex" | "pi"): string {
  let entry = realpathSync(binary);
  if (path.basename(entry) === "volta-shim") {
    if (path.basename(binary) !== provider) throw new Error("Unexpected Volta command");
    const tools = path.resolve(path.dirname(binary), "..", "tools");
    const metadata = JSON.parse(readFileSync(path.join(tools, "user", "bins", provider + ".json"), "utf8"));
    const packages =
      provider === "codex" ? ["@openai/codex"] : ["@earendil-works/pi-coding-agent", "@mariozechner/pi-coding-agent"];
    if (metadata.name !== provider || !packages.includes(metadata.package)) throw new Error("Unexpected Volta package");
    entry = realpathSync(path.join(tools, "image", "packages", metadata.package, "bin", provider));
  }
  if (provider !== "codex" || !entry.endsWith(path.sep + path.join("@openai", "codex", "bin", "codex.js")))
    return entry;

  // Pin the actual app-server binary, not the npm launcher with an env node shebang.
  const arch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : null;
  const targets: Record<string, string> = {
    darwin: "apple-darwin",
    linux: "unknown-linux-musl",
    win32: "pc-windows-msvc",
  };
  const os = targets[process.platform];
  if (!arch || !os) throw new Error("Unsupported Codex platform");
  const triple = arch + "-" + os;
  const exe = process.platform === "win32" ? "codex.exe" : "codex";
  const local = path.resolve(path.dirname(entry), "..");
  let root = local;
  try {
    root = path.dirname(createRequire(entry).resolve(`@openai/codex-${process.platform}-${process.arch}/package.json`));
  } catch {
    // Self-contained npm packages keep vendor next to bin.
  }
  const vendor = path.join(root, "vendor", triple);
  const current = path.join(vendor, "bin", exe);
  return realpathSync(existsSync(current) ? current : path.join(vendor, "codex", exe));
}
