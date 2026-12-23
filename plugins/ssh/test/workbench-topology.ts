import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { startFakeSsh, type FakeSshOptions } from "./fake-server.js";

export const workbenchNodes = [
  { name: "A", host: "127.0.0.1", user: "fixture-a", password: "fixture-password-a" },
  { name: "B", host: "b.ssh-workbench.invalid", user: "fixture-b", password: "fixture-password-b" },
  { name: "C", host: "c.ssh-workbench.invalid", user: "fixture-c", password: "fixture-password-c" },
  { name: "D", host: "d.ssh-workbench.invalid", user: "fixture-d", password: "fixture-password-d" },
] as const;

type NodeOptions = Pick<
  FakeSshOptions,
  | "keyboardRounds"
  | "onAuth"
  | "onExec"
  | "onInteractiveExec"
  | "onInteractiveShell"
  | "onShellClose"
  | "waitWriteFile"
  | "directTcpSocket"
  | "remoteForwarding"
  | "waitRemoteBind"
>;

export function fixtureSocketPath(root: string, name: string) {
  return process.platform === "win32"
    ? path.win32.join("\\\\.\\pipe", `${path.basename(root)}-${name}`)
    : path.join(root, name);
}

/** Only A has a TCP listener. B/C/D are reached by the preceding server's exact destination mapping. */
export async function startWorkbenchTopology(
  options: Partial<Record<(typeof workbenchNodes)[number]["name"], NodeOptions>> = {},
) {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-"));
  const nodes: ((typeof workbenchNodes)[number] & {
    port: number;
    server: Awaited<ReturnType<typeof startFakeSsh>>;
  })[] = [];
  const forwards: { from: string; host: string; port: number; allowed: boolean }[] = [];
  const socketPath = (name: string) => fixtureSocketPath(root, name);
  const close = async () => {
    for (const { server } of nodes) await server.close();
    await rm(root, { recursive: true, force: true });
  };

  try {
    for (const [index, node] of workbenchNodes.entries()) {
      const next = workbenchNodes[index + 1];
      const server = await startFakeSsh({
        ...options[node.name],
        username: node.user,
        password: node.password,
        ...(index > 0 && { socketPath: socketPath(node.name) }),
        directTcpSocket: (host, port) => {
          const socket =
            next !== undefined && host === next.host && port === 22
              ? socketPath(next.name)
              : options[node.name]?.directTcpSocket?.(host, port);
          forwards.push({ from: node.name, host, port, allowed: socket !== undefined });
          return socket;
        },
      });
      nodes.push({ ...node, port: index === 0 ? server.port : 22, server });
    }
  } catch (error) {
    await close();
    throw error;
  }
  return { nodes, forwards, close };
}
