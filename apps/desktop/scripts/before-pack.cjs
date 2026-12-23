const { execFileSync } = require("node:child_process");
const path = require("node:path");

exports.default = async function beforePack(context) {
  const cli = path.resolve(context.packager.projectDir, "../cli");
  execFileSync(process.execPath, ["--import", "tsx", "scripts/bundle-skills.ts", "desktop"], {
    cwd: cli,
    stdio: "inherit",
  });
};
