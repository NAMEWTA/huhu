const { execFileSync } = require("node:child_process");
const path = require("node:path");

exports.default = async function beforePack(context) {
  const cli = path.resolve(context.packager.projectDir, "../cli");
  execFileSync(process.execPath, ["--import", "tsx", "scripts/bundle-skills.ts", "desktop"], { cwd: cli, stdio: "inherit" });
  const archName = { 0: "ia32", 1: "x64", 2: "armv7l", 3: "arm64", 4: "universal" }[context.arch] ?? String(context.arch);
  const target = `${context.electronPlatformName}-${archName}`;
  if (target === "win32-x64") {
    const script = path.resolve(context.packager.projectDir, "../../native/agent-pty/build.ps1");
    execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-File", script], { windowsHide: true, stdio: "inherit" });
  }
  if (target === "linux-x64") {
    const script = path.resolve(context.packager.projectDir, "../../native/agent-pty/build.sh");
    execFileSync("bash", [script], { stdio: "inherit" });
  }
  const vector = path.resolve(context.packager.projectDir, "../../scripts/fetch-knowledge-vector.mjs");
  execFileSync(process.execPath, [vector, target], { windowsHide: true, stdio: "inherit" });
};
