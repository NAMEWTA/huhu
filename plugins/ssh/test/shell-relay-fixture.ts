import { spawn } from "node:child_process";
import net from "node:net";
import type { ServerChannel } from "ssh2";

export function localPosixCommand(channel: ServerChannel, command?: string) {
  const process = spawn("/bin/sh", command === undefined ? [] : ["-c", command], {
    env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
  });
  channel.pipe(process.stdin);
  process.stdout.pipe(channel, { end: false });
  process.stderr.resume();
  process.stdin.on("error", () => channel.end());
  process.once("error", () => channel.destroy());
  process.once("close", (code) => {
    channel.exit(code ?? 1);
    channel.end();
  });
  channel.once("close", () => process.kill());
}

export const localPosixRelayShell = (channel: ServerChannel) => localPosixCommand(channel);

/** The OpenSSH PTY normally translates Enter (CR) to LF for the remote shell. */
export function openPosixTestPty(channel: ServerChannel, cwd: string): Promise<void> {
  const windows = process.platform === "win32";
  const bash = process.env.HUHU_TEST_BASH;
  const args = process.platform === "darwin" ? ["-q", "/dev/null", "/bin/sh"] : ["-qefc", "/bin/sh", "/dev/null"];
  // Git Bash uses pipes here, so reproduce the remote PTY's Enter translation.
  const pty = windows
    ? spawn(bash!, ["--noprofile", "--norc", "-s"], {
        cwd,
        windowsHide: true,
        env: { SystemRoot: process.env.SystemRoot, HOME: cwd, TERM: "xterm-256color" },
      })
    : spawn("/usr/bin/script", args, { cwd, env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8", TERM: "xterm-256color" } });
  if (windows) channel.on("data", (chunk: Buffer) => pty.stdin.write(chunk.toString().replaceAll("\r", "\n")));
  else channel.pipe(pty.stdin);
  pty.stdout.pipe(channel, { end: false });
  pty.stderr.pipe(channel, { end: false });
  pty.stdin.on("error", () => channel.end());
  pty.once("error", () => channel.destroy());
  channel.once("close", () => pty.kill());
  return new Promise((resolve) =>
    pty.once("close", (code) => {
      if (!channel.destroyed) {
        channel.exit(code ?? 1);
        channel.end();
      }
      resolve();
    }),
  );
}

export function relayToLoopback(port: number) {
  return (channel: ServerChannel) => {
    channel.write("fixture shell startup\n");
    channel.once("data", (input: Buffer) => {
      const match = /HUHU_RELAY_ ([a-f0-9]{32}) && exec nc '127\.0\.0\.1' (\d+); exit\n$/u.exec(input.toString());
      if (!match || Number(match[2]) !== port) {
        channel.end();
        return;
      }
      const upstream = net.connect(port, "127.0.0.1");
      upstream.once("error", () => channel.destroy());
      channel.once("close", () => upstream.destroy());
      upstream.once("data", (banner) => {
        channel.write("HUHU_REL");
        channel.write(Buffer.concat([Buffer.from(`AY_${match[1]}\n`), banner]));
        upstream.pipe(channel).pipe(upstream);
      });
    });
  };
}
