import { statSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

// Adapt cross-spawn 7.0.6's Windows command and argument escaping to the
// bundled engine. Only a resolved batch launcher goes through cmd.exe.
function escapeMeta(text: string) {
  return text.replace(/([()\][%!^`"<>&|;, *?])/g, "^$1");
}
function argument(text: string, shim: boolean) {
  const quoted = text.replace(/(?=(\\+?)?)\1"/g, '$1$1\\"').replace(/(?=(\\+?)?)\1$/g, "$1$1");
  const escaped = escapeMeta('"' + quoted + '"');
  return shim ? escapeMeta(escaped) : escaped;
}

export function windowsCommand(command: string, args: string[], cwd: string | undefined, env: Record<string, string>) {
  if (/\.(com|exe)$/i.test(command)) return { command, args, windowsVerbatimArguments: false };
  const batch = /\.(cmd|bat)$/i;
  const base = resolve(cwd ?? ".");
  const dirs = /[\\/]/.test(command) ? [base] : [base, ...(env["PATH"] ?? "").split(delimiter)];
  const extensions = batch.test(command) ? [""] : (process.env["PATHEXT"] ?? ".COM;.EXE;.BAT;.CMD").split(";").filter((ext) => /^\.(com|exe|cmd|bat)$/i.test(ext));
  for (const dir of dirs) {
    for (const ext of extensions) {
      const path = resolve(base, dir.replace(/^"|"$/g, ""), command + ext);
      if (!statSync(path, { throwIfNoEntry: false })?.isFile()) continue;
      if (!batch.test(path)) return { command: path, args, windowsVerbatimArguments: false };
      if ([path, ...args].some((part) => /[\r\n]/.test(part))) throw new Error("批处理命令与参数不能包含换行");
      const shim = /node_modules[\\/]\.bin[\\/][^\\/]+\.cmd$/i.test(path);
      const line = [escapeMeta(path), ...args.map((arg) => argument(arg, shim))].join(" ");
      return { command: join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "cmd.exe"), args: ["/d", "/v:off", "/s", "/c", '"' + line + '"'], windowsVerbatimArguments: true };
    }
  }
  return { command, args, windowsVerbatimArguments: false };
}
