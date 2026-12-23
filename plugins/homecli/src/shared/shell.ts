export type ShellName = "default" | "bash" | "zsh" | "sh" | "powershell" | "cmd";

export function shellProgram(shell: ShellName, platform: NodeJS.Platform = process.platform): string {
  if (shell === "powershell") return platform === "win32" ? "powershell.exe" : "pwsh";
  if (shell === "cmd" || (shell === "default" && platform === "win32")) return "cmd.exe";
  return shell === "default" ? "/bin/sh" : shell;
}

/** 终端命令的执行方式：命令作为一个独立参数交给 shell（`-c` / `-Command` / `/c`），所以能拿到退出码，也不做字符串拼接。 */
export function shellCommand(
  shell: ShellName,
  command: string,
  platform: NodeJS.Platform = process.platform,
): string[] {
  const program = shellProgram(shell, platform);
  if (shell === "powershell") return [program, "-NoProfile", "-Command", command];
  if (program === "cmd.exe") return [program, "/d", "/s", "/c", command];
  return [program, "-c", command];
}
