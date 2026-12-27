import { createServer, type Socket } from "node:net";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { FrameDecoder, FrameKind, encodeFrame } from "@huhu/herdr-client";

type Rpc = { id: number; method: string; params: Record<string, unknown> };
type Terminal = {
  address: string;
  pid: number;
  cwd?: string;
  foreground?: { cwd?: string } | null;
  argv?: string[];
  title?: string;
  created_ms: number;
  state: string;
  labels: Record<string, unknown>;
  finished_ms: number | null;
  exit_code: number | null;
  keep?: boolean;
  parent?: string;
  die_with_parent?: boolean;
  status?: { state: string; app?: string };
  status_ms?: number;
};
type Machine = {
  id: string;
  name: string;
  host: string;
  target: string;
  why?: string;
  version: string;
  state: string;
  session: string | null;
  via: boolean;
  temporary: boolean;
  keeps_running_after_logout: boolean | null;
};
const data = Buffer.from([0, 255, 42, 0x0a]);
const methods = [
  "machine.list",
  "machine.add",
  "machine.connect",
  "machine.rename",
  "machine.rm",
  "machine.exec",
  "file.read",
  "doc.get",
  "doc.set",
  "events.subscribe",
  "terminal.list",
  "terminal.get",
  "terminal.run",
  "terminal.attach",
  "terminal.kill",
  "terminal.keep",
  "terminal.label",
];

type FixtureReply = { result: unknown } | { error: { kind: string; message: string } };
export const fixtureHcTemplates = [{ name: "fixture-review", description: "代码审查" }];

export async function startHcMachineCore(respond?: (rpc: Rpc) => FixtureReply | undefined) {
  const dir = await mkdtemp(path.join(tmpdir(), "huhu-machine-"));
  const endpoint = process.platform === "win32" ? `\\\\.\\pipe\\${path.basename(dir)}` : path.join(dir, "hc.sock");
  const calls: Rpc[] = [];
  const terminals = new Map<string, Terminal>();
  const machines = new Map<string, Machine>();
  const documents = new Map<string, { version: number; value: unknown }>();
  const faults = {
    loseRunReply: false,
    conflictOnLayout: false,
    terminalUnavailable: false,
    connectFailure: false,
    keep: "ok" as "ok" | "ignored" | "lost-reply",
  };
  const sockets = new Set<Socket>();
  const relayed = new Map<Socket, string>();
  const input: Buffer[] = [];
  const attached: string[] = [];
  const hello = {
    core: { id: "fixture-engine-core", name: "fixture-host" },
    version: "0.1.22",
    generation: 1,
    methods,
    features: ["framed", "attach", "events"],
  };
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => {
      sockets.delete(socket);
      relayed.delete(socket);
    });
    socket.on("error", () => undefined);
    let framed = false;
    let channelOpen = false;
    let plain = Buffer.alloc(0);
    const frames = new FrameDecoder();
    const notify = (channel: number, kind: number, payload: Buffer) =>
      socket.write(encodeFrame({ channel, kind, payload }));

    function handle({ id, method, params }: Rpc) {
      calls.push({ id, method, params });
      const reply = (result: unknown) => {
        const payload = Buffer.from(JSON.stringify({ jsonrpc: "2.0", id, result }));
        if (framed) notify(0, FrameKind.DATA, payload);
        else socket.write(Buffer.concat([payload, Buffer.from("\n")]));
      };
      const fail = (kind: string, message: string) => {
        const payload = Buffer.from(
          JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32000, message, data: { kind } } }),
        );
        if (framed) notify(0, FrameKind.DATA, payload);
        else socket.write(Buffer.concat([payload, Buffer.from("\n")]));
      };
      const override = respond?.({ id, method, params });
      if (override)
        return "result" in override ? reply(override.result) : fail(override.error.kind, override.error.message);
      switch (method) {
        case "hello":
          reply({ ...hello, framed: params.framed === true });
          framed = params.framed === true;
          break;
        case "machine.list":
          reply({ machines: [...machines.values()] });
          break;
        case "machine.add": {
          if (params.target === "login-needed")
            return fail("needs_login", "SSH authentication to login-needed requires a password or verification code");
          if (params.target === "first-key")
            return fail("unreachable", "cannot reach first-key: Host key verification failed.");
          if (params.target === "offline") return fail("unreachable", "cannot reach offline: Connection timed out");
          const name = String(params.name ?? params.target);
          const machine = {
            id: `host-${name}`,
            name,
            host: "fixture-host",
            target: String(params.via ?? params.target),
            version: "0.1.22",
            state: "connected",
            session: typeof params.session === "string" ? params.session : null,
            via: typeof params.via === "string",
            temporary: params.temporary === true,
            keeps_running_after_logout: name === "box" ? null : true,
          };
          machines.set(name, machine);
          reply(machine);
          break;
        }
        case "machine.connect": {
          const machine = machines.get(String(params.machine));
          if (machine && ["unreachable", "disconnected", "failed"].includes(machine.state)) {
            if (faults.connectFailure) {
              machine.state = "failed";
              machine.why = "目标机连接超时，测试夹具拒绝此次重试";
            } else {
              machine.state = "connected";
              delete machine.why;
            }
          }
          reply(machine);
          break;
        }
        case "machine.rename": {
          const machine = machines.get(String(params.machine));
          if (!machine) return fail("machine_unknown", "unknown machine");
          machines.delete(machine.name);
          const next = String(params.new_name);
          for (const [address, terminal] of terminals) {
            if (!address.startsWith(`${machine.name}/`)) continue;
            terminals.delete(address);
            terminal.address = `${next}/${address.split("/")[1]}`;
            terminals.set(terminal.address, terminal);
          }
          machine.name = next;
          machines.set(next, machine);
          reply(machine);
          break;
        }
        case "machine.rm":
          machines.delete(String(params.machine));
          reply({ removed: true });
          break;
        case "doc.get":
        case "doc.set": {
          const name = String(params.name);
          if (!/^[a-z0-9][a-z0-9._-]{0,31}$/u.test(name)) return fail("invalid_params", "invalid document name");
          const current = documents.get(name) ?? { version: 0, value: null };
          if (method === "doc.get") return reply(current);
          if (faults.conflictOnLayout) {
            faults.conflictOnLayout = false;
            const version = current.version + 1;
            documents.set(name, { version, value: current.value });
            return fail("conflict", `document is at ${version}`);
          }
          if (params.version !== current.version) return fail("conflict", `document is at ${current.version}`);
          const version = current.version + 1;
          documents.set(name, { version, value: params.value });
          return reply({ version });
        }
        case "terminal.run": {
          const machine = [...machines.values()].find(({ id }) => id === params.on);
          if (params.on && !machine) return fail("machine_unknown", "unknown machine");
          const address = machine
            ? `${machine.name}/t${3 + [...terminals.keys()].filter((key) => key.startsWith(`${machine.name}/`)).length}`
            : `t${terminals.size + 1}`;
          const record = {
            address,
            pid: 4303,
            ...(typeof params.cwd === "string" && { cwd: params.cwd }),
            ...(Array.isArray(params.argv) && {
              argv:
                params.argv[0] === "fixture-review" ? ["/bin/sh", "-c", "fixture agent"] : (params.argv as string[]),
            }),
            created_ms: 1_796_024_000_000,
            state: "live",
            labels: params.labels as Record<string, unknown>,
            finished_ms: null,
            exit_code: null,
          };
          terminals.set(address, record);
          if (faults.loseRunReply) {
            faults.loseRunReply = false;
            return fail("unavailable", "terminal.run response timed out");
          }
          reply({ address });
          break;
        }
        case "terminal.get": {
          if (faults.terminalUnavailable) return fail("unavailable", "terminal is not verifiable yet");
          const record = terminals.get(String(params.terminal));
          if (!record) return fail("not_found", "unknown terminal");
          reply(record);
          break;
        }
        case "terminal.kill":
        case "terminal.keep":
        case "terminal.label": {
          const record = terminals.get(String(params.terminal));
          if (!record) return fail("not_found", "unknown terminal");
          if (method === "terminal.kill") {
            record.state = "finished";
            record.finished_ms = record.created_ms + 1;
          } else if (method === "terminal.keep") {
            if (faults.keep === "ignored") return reply({ ...record, keep: true });
            record.keep = params.keep === true;
            if (faults.keep === "lost-reply") return fail("unavailable", "terminal.keep response timed out");
          } else
            for (const [key, value] of Object.entries(params.labels as Record<string, string>)) {
              if (value) record.labels[key] = value;
              else delete record.labels[key];
            }
          reply(record);
          break;
        }
        case "terminal.list":
          if (faults.terminalUnavailable && params.labels)
            return fail("unavailable", "terminal inventory is not verifiable yet");
          reply({
            terminals: [...terminals.values()].filter(
              (terminal) =>
                !params.labels ||
                Object.entries(params.labels).every(
                  ([key, value]) => (terminal.labels as Record<string, unknown>)[key] === value,
                ),
            ),
          });
          break;
        case "templates.list":
          reply({ templates: fixtureHcTemplates });
          break;
        case "terminal.attach": {
          const record = terminals.get(String(params.terminal));
          if (!record) return fail("not_found", "unknown terminal");
          attached.push(record.address);
          if (record.address.includes("/")) relayed.set(socket, record.address);
          channelOpen = true;
          reply({ channel: 1, terminal: record });
          notify(1, FrameKind.DATA, data);
          notify(1, FrameKind.DATA, Buffer.from("fixture-ready"));
          break;
        }
        case "events.subscribe":
          reply({ seq: 0, terminals: [] });
          break;
        case "server.status":
          reply({ version: hello.version, core: hello.core, pid: process.pid });
          break;
        default:
          fail("invalid_request", "method not supported by fixture");
      }
    }

    socket.on("data", (chunk) => {
      if (framed) {
        for (const frame of frames.push(chunk)) {
          if (frame.channel === 0 && frame.kind === FrameKind.DATA)
            handle(JSON.parse(frame.payload.toString("utf8")) as Rpc);
          if (channelOpen && frame.channel === 1 && frame.kind === FrameKind.DATA) {
            input.push(frame.payload);
            notify(1, FrameKind.DATA, frame.payload);
          }
        }
        return;
      }
      plain = Buffer.concat([plain, chunk]);
      let end: number;
      while ((end = plain.indexOf(10)) >= 0) {
        const request = plain.subarray(0, end);
        plain = plain.subarray(end + 1);
        handle(JSON.parse(request.toString("utf8")) as Rpc);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(endpoint, resolve));
  return {
    endpoint,
    calls,
    terminals,
    machines,
    documents,
    faults,
    attached,
    data,
    input,
    dropRelay: (name: string) => {
      const notice = Buffer.from(`\x18\r\n[line to ${name} lost; reconnecting...]\r\n`);
      for (const [socket, address] of relayed) {
        if (!address.startsWith(`${name}/`)) continue;
        for (const chunk of [notice.subarray(0, 5), notice.subarray(5)])
          socket.write(encodeFrame({ channel: 1, kind: FrameKind.DATA, payload: chunk }));
      }
    },
    disconnect: () => {
      for (const socket of sockets) socket.destroy();
    },
    close: async () => {
      for (const socket of sockets) socket.destroy();
      const closed = once(server, "close");
      server.close();
      await closed;
      await rm(dir, { recursive: true, force: true });
    },
  };
}
