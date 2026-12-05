const { execFileSync } = require("node:child_process");
const { statSync } = require("node:fs");
const path = require("node:path");

exports.default = function afterPack(context) {
  const resources = context.packager.getResourcesDir(context.appOutDir);
  const webEntry = path.join(resources, "web", "index.html");
  if (!statSync(webEntry, { throwIfNoEntry: false })?.isFile()) throw new Error(`安装包缺少独立 Web 入口 ${webEntry}`);
  const cli = path.resolve(context.packager.projectDir, "../cli");
  execFileSync(process.execPath, ["--import", "tsx", "scripts/bundle-skills.ts", "verify", path.join(resources, "skills")], { cwd: cli, stdio: "inherit" });
};
