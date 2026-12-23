import { errors } from "@huhu/contracts";
import { statSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

// Match HomeCLI's historyInvocation. cmd parses the line again when a batch
// launcher forwards %*. Paired quotes keep metacharacters inside the argument
// on both passes. The child argv parser consumes each pair as a literal quote.
function batchArgument(value: string) {
  const quoted = value.replace(/\\+|["%]/g, (part: string, index: number) => {
    if (part === '"') return '""';
    // Separate percent signs with an empty expansion (requires /e:on).
    if (part === "%") return "%%cd:~,%";
    // Double backslash runs only before an embedded or closing quote.
    const next = value[index + part.length];
    return next === undefined || next === '"' ? part + part : part;
  });
  return '"' + quoted + '"';
}

const cmdLimit = 8191;
const terminators = ["\0", "\r", "\n", "\x1a"];
function batchCommand(path: string, args: string[]) {
  const parts = [path, ...args];
  if (path.includes('"') || parts.some((part) => terminators.some((character) => part.includes(character))))
    throw errors.invalidInput("批处理路径或参数含有不支持的字符");
  const command = join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "cmd.exe");
  const options = ["/d", "/s", "/e:on", "/v:off", "/c"];
  // Reject overlong inputs before encoding and check the actual cmd line too.
  const tooLong = () => errors.invalidInput("批处理命令行过长，请缩短路径或参数");
  if (parts.reduce((size, part) => size + part.length + 3, 0) > cmdLimit) throw tooLong();
  const line = '"' + parts.map(batchArgument).join(" ") + '"';
  if ([command, ...options, line].join(" ").length > cmdLimit) throw tooLong();
  return { command, args: [...options, line], windowsVerbatimArguments: true };
}

export function windowsCommand(command: string, args: string[], cwd: string | undefined, env: Record<string, string>) {
  if (/\.(com|exe)$/i.test(command)) return { command, args, windowsVerbatimArguments: false };
  const batch = /\.(cmd|bat)$/i;
  const base = resolve(cwd ?? ".");
  const dirs = /[\\/]/.test(command) ? [base] : [base, ...(env["PATH"] ?? "").split(delimiter)];
  const extensions = batch.test(command)
    ? [""]
    : (process.env["PATHEXT"] ?? ".COM;.EXE;.BAT;.CMD").split(";").filter((ext) => /^\.(com|exe|cmd|bat)$/i.test(ext));
  for (const dir of dirs) {
    for (const ext of extensions) {
      const path = resolve(base, dir.replace(/^"|"$/g, ""), command + ext);
      if (!statSync(path, { throwIfNoEntry: false })?.isFile()) continue;
      if (!batch.test(path)) return { command: path, args, windowsVerbatimArguments: false };
      return batchCommand(path, args);
    }
  }
  // Do not fall back to passing an unresolved batch file to native spawn.
  if (/\.(?:cmd|bat)[. ]*$/i.test(command)) throw errors.invalidInput("找不到 MCP 批处理程序或工作目录");
  return { command, args, windowsVerbatimArguments: false };
}
