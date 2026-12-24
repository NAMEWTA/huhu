const { execFileSync } = require("node:child_process");
const { statSync } = require("node:fs");
const path = require("node:path");

exports.default = function afterPack(context) {
  const resources = context.packager.getResourcesDir(context.appOutDir);
  for (const removed of ["agent-pty", "protected-launch"]) {
    if (statSync(path.join(resources, removed), { throwIfNoEntry: false }))
      throw new Error(`安装包包含已退役的终端组件 ${removed}`);
  }
  const webEntry = path.join(resources, "web", "web.html");
  if (!statSync(webEntry, { throwIfNoEntry: false })?.isFile()) throw new Error(`安装包缺少独立 Web 入口 ${webEntry}`);
  const desktop = context.packager.projectDir;
  execFileSync(
    process.execPath,
    [
      path.resolve(desktop, "../../scripts/check-asar-contents.mjs"),
      path.join(resources, "app.asar"),
      "--projections",
      path.join(desktop, "out/renderer"),
      path.resolve(desktop, "../web/dist"),
    ],
    { stdio: "inherit" },
  );
  const cli = path.resolve(desktop, "../cli");
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/bundle-skills.ts", "verify", path.join(resources, "skills")],
    { cwd: cli, stdio: "inherit" },
  );
};
