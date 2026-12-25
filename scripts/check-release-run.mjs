import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { requireReleaseRun } from "./release-run-context.ts";

const [job, target] = process.argv.slice(2);
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
console.log(JSON.stringify(requireReleaseRun(process.env, process, commit, version, job, target)));
