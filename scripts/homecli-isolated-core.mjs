import { execFile } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, symlink } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import path from "node:path";
import { Transform } from "node:stream";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";

const execute = promisify(execFile);

/** @param {string} value */
export function shellQuote(value) {
  return "'" + value.replaceAll("'", "'\"'\"'") + "'";
}

/**
 * Private Linux Core with a distinct socket, home and daemon state.
 * @param {string} directory
 * @param {string} hc
 */
export async function isolatedCore(directory, hc) {
  const home = path.join(directory, "home");
  const bin = path.join(directory, "bin");
  const endpoint = path.join(directory, "hc.sock");
  const session = "homecli-test";
  await Promise.all(
    [directory, home, bin, path.join(directory, "runtime")].map((p) => mkdir(p, { recursive: true, mode: 0o700 })),
  );
  await symlink(hc, path.join(bin, "herdr-core"));
  const isolated = {
    HOME: home,
    XDG_CONFIG_HOME: path.join(directory, "config"),
    XDG_DATA_HOME: path.join(directory, "data"),
    XDG_STATE_HOME: path.join(directory, "state"),
    XDG_RUNTIME_DIR: path.join(directory, "runtime"),
    HC_SOCKET: endpoint,
    HC_SESSION: session,
    CODEX_HOME: path.join(home, ".codex"),
    PATH: bin + ":/usr/bin:/bin",
  };
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^HC_|^HERDR_/u.test(name))),
    ...isolated,
  };
  /** @param {...string} args */
  const call = (...args) => execute(hc, args, { env, cwd: directory, timeout: 15_000, maxBuffer: 4 * 1024 * 1024 });
  /** @param {...string} args */
  const json = async (...args) => {
    const separator = args.indexOf("--");
    args.splice(separator === -1 ? args.length : separator, 0, "--json");
    return JSON.parse((await call(...args)).stdout);
  };
  const via = (socket = endpoint) =>
    "env " +
    Object.entries({ ...isolated, HC_SOCKET: socket })
      .map(([name, value]) => shellQuote(name + "=" + value))
      .join(" ") +
    " /bin/sh -c";

  return {
    endpoint,
    session,
    home,
    bin,
    env,
    call,
    json,
    via,
    start: () => json("server", "start"),
    async stop() {
      if (!existsSync(endpoint)) return;
      try {
        const { terminals } = await json("ls");
        for (const { address } of terminals) {
          if (typeof address === "string" && !address.includes("/")) await json("kill", address);
        }
      } finally {
        await json("server", "stop");
      }
    },
  };
}

/** @typedef {{seed:number,dropEvery:number,delay:number}} WireProfile */
/** @typedef {{eligible:number,dropped:number,passed:number}} WireCounts */
/**
 * @param {WireProfile} profile
 * @param {WireCounts} counts
 */
function shapedWire(profile, counts) {
  /** @type {Buffer} */
  let buffer = Buffer.alloc(0);
  let framed = false;
  let position = profile.seed;
  return new Transform({
    transform(chunk, _encoding, callback) {
      buffer = Buffer.concat([buffer, chunk]);
      /** @type {Buffer[]} */
      const ready = [];
      while (buffer.length) {
        if (framed && buffer.length < 9) break;
        const end = framed ? 9 + buffer.readUInt32LE(5) : buffer.indexOf(10) + 1;
        if (end > 16 * 1024 * 1024 + 9) return callback(new RangeError("HC relay frame exceeds its protocol limit"));
        if (end === 0 || buffer.length < end) break;
        const message = buffer.subarray(0, end);
        buffer = buffer.subarray(end);
        if (!framed) {
          try {
            const line = JSON.parse(message.toString("utf8"));
            framed = line.params?.framed === true || line.result?.framed === true;
          } catch {
            // Preserve plain diagnostics.
          }
        } else if (message.readUInt32LE(0) > 0 && message[4] === 0) {
          counts.eligible++;
          if (++position % profile.dropEvery === 0) {
            counts.dropped++;
            continue;
          }
        }
        counts.passed++;
        ready.push(message);
      }
      if (!ready.length) {
        callback();
        return;
      }
      void wait(profile.delay).then(() => callback(null, Buffer.concat(ready)), callback);
    },
  });
}

/**
 * Private loopback relay with optional, deterministic message shaping.
 * @param {string} endpoint
 * @param {string} destination
 * @param {WireProfile | undefined} [profile]
 */
export async function localCoreRelay(endpoint, destination, profile = undefined) {
  let enabled = true;
  /** @type {Set<{downstream:import("node:net").Socket,upstream:import("node:net").Socket}>} */
  const connections = new Set();
  const traffic = {
    upstream: { eligible: 0, dropped: 0, passed: 0 },
    downstream: { eligible: 0, dropped: 0, passed: 0 },
    peakConnections: 0,
  };
  const server = createServer((downstream) => {
    if (!enabled) return downstream.destroy();
    const upstream = createConnection(destination);
    const up = profile && shapedWire(profile, traffic.upstream);
    const down = profile && shapedWire(profile, traffic.downstream);
    const pair = { downstream, upstream };
    const close = () => {
      downstream.destroy();
      upstream.destroy();
      up?.destroy();
      down?.destroy();
      connections.delete(pair);
    };
    connections.add(pair);
    traffic.peakConnections = Math.max(traffic.peakConnections, connections.size);
    downstream.on("error", close).on("close", close);
    upstream.on("error", close).on("close", close);
    if (up && down) {
      downstream.pipe(up.on("error", close)).pipe(upstream);
      upstream.pipe(down.on("error", close)).pipe(downstream);
    } else {
      downstream.pipe(upstream);
      upstream.pipe(downstream);
    }
  });
  server.listen(endpoint);
  await once(server, "listening");
  const disconnect = () => {
    enabled = false;
    for (const { downstream, upstream } of connections) {
      downstream.destroy();
      upstream.destroy();
    }
  };
  return {
    endpoint,
    traffic,
    disconnect,
    reconnect() {
      enabled = true;
    },
    get connections() {
      return connections.size;
    },
    async close() {
      disconnect();
      server.close();
      await once(server, "close");
    },
  };
}
