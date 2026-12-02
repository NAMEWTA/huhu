const { execFileSync } = require("node:child_process");
const path = require("node:path");

exports.default = function afterPack(context) {
  const resources = context.packager.getResourcesDir(context.appOutDir);
  const cli = path.resolve(context.packager.projectDir, "../cli");
  execFileSync(process.execPath, ["--import", "tsx", "scripts/bundle-skills.ts", "verify", path.join(resources, "skills")], { cwd: cli, stdio: "inherit" });
};
