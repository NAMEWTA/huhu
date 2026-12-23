import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { TargetMachine } from "./target-machine.js";
import { LinuxNativeChoiceSha256, LinuxVersion } from "./codex-dispatch.js";

const digest = z.string().regex(/^[0-9a-f]{64}$/u);
const version = z.object({
  home: z.string(),
  command: z.string(),
  binaryStamp: digest,
  configStamp: digest.nullable(),
});

// Run a fixed helper with RPC stdin. User text is data and is never an argv or shell fragment.
const helper = String.raw`
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const net = require('node:net');
const spawn = require('node:child_process').spawnSync;
const [op, namespace, expectedVersion, expectedDigest] = process.argv.slice(1);
const payload = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
const send = (value) => process.stdout.write(JSON.stringify(value));
const rootHome = process.env.HUHU_CODEX_DISPATCH_HOME;
const binary = process.env.HUHU_CODEX_DISPATCH_BIN;
const digest = /^[0-9a-f]{64}$/;
function stamp(file) {
  const s = fs.statSync(file, {bigint:true});
  if (!s.isFile()) throw new Error('Not a regular file');
  return crypto.createHash('sha256').update(JSON.stringify([file, String(s.ino), String(s.size), String(s.mtimeNs)])).digest('hex');
}
function privateDir(dir, create) {
  if (create) { try { fs.mkdirSync(dir, {mode:0o700}); } catch (e) { if (e.code !== 'EEXIST') throw e; } }
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077) || fs.realpathSync(dir) !== dir) throw new Error('Private directory unavailable');
  return dir;
}
function profile() {
  if (process.platform !== 'linux' || process.arch !== 'x64' || typeof ''.isWellFormed !== 'function' || !rootHome || !binary || !path.isAbsolute(rootHome) || !path.isAbsolute(binary)) return null;
  const home = privateDir(fs.realpathSync(rootHome), false);
  const defaults = [path.join(os.homedir(), '.codex'), process.env.CODEX_HOME].filter(Boolean).map((value) => fs.existsSync(value) ? fs.realpathSync(value) : path.resolve(value));
  if (defaults.some((defaultHome) => home === defaultHome || home.startsWith(defaultHome + '/') || defaultHome.startsWith(home + '/'))) return null;
  const command = fs.realpathSync(binary);
  const executable = fs.openSync(command, 'r');
  const hash = crypto.createHash('sha256');
  try { const block=Buffer.alloc(1 << 20); let n; while ((n=fs.readSync(executable,block)) > 0) hash.update(block.subarray(0,n)); }
  finally { fs.closeSync(executable); }
  if (hash.digest('hex') !== expectedDigest) return null;
  const check = spawn(command, ['--version'], {env: {HOME:home, CODEX_HOME:home, PATH:process.env.PATH}, encoding:'utf8', timeout:2500, maxBuffer:4096});
  if (check.status !== 0 || check.stdout.trim() !== expectedVersion) return null;
  const config = path.join(home, 'config.toml');
  return {home, command, binaryStamp:stamp(command), configStamp:fs.existsSync(config) ? stamp(config) : null};
}
function credentials(name) {
  if (!digest.test(name)) throw new Error('Invalid namespace');
  const home = privateDir(fs.realpathSync(rootHome), false);
  const vault = privateDir(path.join(home, '.huhu-controlled'), op === 'setup');
  return privateDir(path.join(vault, name), op === 'setup');
}
function put(file, bytes) {
  try { fs.writeFileSync(file, bytes, {flag:'wx',mode:0o600,flush:true}); }
  catch (error) { if (error.code !== 'EEXIST' || !fs.readFileSync(file).equals(bytes)) throw error; }
}
function sign(secret, name, data) { return crypto.createHmac('sha256', Buffer.from(secret,'hex')).update(JSON.stringify([name,data])).digest('hex'); }
function artifacts(dir, names) {
  const results = [];
  const selected = names.concat(payload.dispatchId ? fs.readdirSync(dir).filter((name) => /^report-codex-[0-9a-f]{64}\.json$/.test(name)).map((name) => name.slice(0,-5)) : []);
  for (const name of selected) {
    if (!/^[a-z0-9-]+$/.test(name) || name.length > 180) throw new Error('Invalid receipt name');
    const file = path.join(dir, name + '.json');
    try {
      const s = fs.lstatSync(file);
      if (!s.isFile() || s.size > 128000) continue;
      const envelope=JSON.parse(fs.readFileSync(file,'utf8'));
      if (!name.startsWith('report-') || envelope.data?.receipt?.execution?.dispatchId === payload.dispatchId) results.push({name,envelope});
      if (results.length >= 64) break;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return results;
}
if (op === 'probe') {
  try { send(profile()); } catch { send(null); }
} else if (op === 'setup') {
  const actual = profile();
  if (!actual || JSON.stringify(actual) !== JSON.stringify(payload.profile)) throw new Error('Controlled Codex profile changed');
  const dir = credentials(namespace);
  const helper = path.join(dir, 'codex-dispatch-helper.cjs');
  put(helper, Buffer.from(payload.helper, 'base64'));
  const config = path.join(dir, 'launch.json');
  put(config, Buffer.from(JSON.stringify({...payload.identity, ...actual, node:process.execPath, helper, helperStamp:stamp(helper), args:[], ...payload.options, nativeChoiceBridge:true})));
  send({argv:[process.execPath,helper,config]});
} else if (op === 'read') {
  send(artifacts(credentials(namespace), payload.names));
} else if (op === 'submit') {
  const dir = credentials(namespace);
  const launch = JSON.parse(fs.readFileSync(path.join(dir,'launch.json'),'utf8'));
  const thread = artifacts(dir,['thread'])[0]?.envelope;
  if (!thread || thread.mac !== sign(launch.secret,'thread',thread.data) || thread.data.attempt !== launch.attempt || thread.data.threadId !== payload.data.execution.sessionBinding.nativeSessionId || thread.data.pid !== payload.pid || thread.data.address !== payload.data.execution.sessionBinding.coreAddress) throw new Error('Worker identity changed');
  const nonce = crypto.randomBytes(32).toString('hex');
  const transport = net.createConnection(thread.data.socket);
  transport.setEncoding('utf8');
  transport.setTimeout(2500, () => transport.destroy(new Error('Native control timed out')));
  transport.on('error', () => {process.exitCode=1});
  transport.once('connect', () => transport.write(nonce + '\n'));
  let authenticated = false, buffer = '';
  transport.on('data', (chunk) => {
    buffer += chunk;
    if (buffer.length > 4096) return transport.destroy(new Error('Invalid native control data'));
    if (!buffer.endsWith('\n')) return;
    if (!authenticated) {
      if (buffer.trim() !== sign(launch.secret,'ready',nonce)) return transport.destroy(new Error('Native control proof failed'));
      authenticated = true;
      buffer = '';
      return transport.end(JSON.stringify({data:payload.data,mac:sign(launch.secret,'input',[nonce,payload.data])})+'\n');
    }
  });
  transport.once('close', () => send({authenticated, response:buffer.trim() || null, nonce}));
}
`;

export function remoteSignature(secret: string, name: string, data: unknown) {
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(JSON.stringify([name, data]))
    .digest("hex");
}

export function validRemoteSignature(secret: string, name: string, data: unknown, mac: unknown) {
  return (
    typeof mac === "string" &&
    digest.safeParse(mac).success &&
    timingSafeEqual(Buffer.from(mac, "hex"), Buffer.from(remoteSignature(secret, name, data), "hex"))
  );
}

export async function remoteCodexCall(
  target: TargetMachine,
  cwd: string,
  op: "probe" | "setup" | "read" | "submit",
  namespace: string,
  stdin = {},
) {
  const result = await target.run(
    ["node", "-e", helper, op, namespace, LinuxVersion, LinuxNativeChoiceSha256],
    cwd,
    7,
    JSON.stringify(stdin),
  );
  if (result.code !== 0) return undefined;
  return JSON.parse(result.stdout) as unknown;
}

export async function remoteCodexProfile(target: TargetMachine, cwd: string) {
  const value = version.safeParse(await remoteCodexCall(target, cwd, "probe", ""));
  return value.success ? value.data : undefined;
}
