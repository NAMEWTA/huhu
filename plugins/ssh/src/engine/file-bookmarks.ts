import { lstatSync } from "node:fs";
import path from "node:path";
import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, defineCapabilityDescriptor, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { z } from "zod";
import { FileSessionId, RemoteFilePath } from "../shared/files.js";
import type { FileSessions } from "./file-sessions.js";

// This filename is intentionally a constant under the non-portable Vault directory.
// A remote directory is JSON data only; it is never joined to a local filesystem path.
const FILE = ".huhu/local/ssh-bookmarks.json";
const MAX_BYTES = 256 * 1024;
const LIMIT_HOSTS = 256;
const LIMIT_PATHS = 128;
const RemoteDirectory = RemoteFilePath.refine((s) => !s.includes("\0"));
const Paths = z.array(RemoteDirectory).max(LIMIT_PATHS);
const Result = z.strictObject({ paths: Paths });
const Host = z.strictObject({ hostId: z.string().min(1).max(256), paths: Paths });
const State = z.strictObject({ version: z.literal(1), hosts: z.array(Host).max(LIMIT_HOSTS) });
const privateCapability = { plugin: "ssh", exposable: false, defaultExposed: false, risk: "normal" } as const;
export const sshFileBookmarkDescriptors = {
  fileBookmarksGet: defineCapabilityDescriptor({
    ...privateCapability,
    name: "ssh.fileSessions.bookmarks.get",
    title: "读取当前 SSH 主机的设备书签",
    description: "仅读取这个 Vault 副本内当前文件会话所属主机的目录书签。",
    scope: "read",
    input: FileSessionId,
    output: Result,
  }),
  fileBookmarksSet: defineCapabilityDescriptor({
    ...privateCapability,
    name: "ssh.fileSessions.bookmarks.set",
    title: "更新当前 SSH 主机的设备书签",
    description: "添加或移除一个远端目录书签，不读取远端文件，不随资料库导出。",
    scope: "write",
    input: FileSessionId.extend({ path: RemoteDirectory, present: z.boolean() }),
    output: Result,
  }),
};

type Files = HuhuApi["vault"]["files"];
type Library = z.infer<typeof State>;
const invalidFile = () => errors.invalidInput("本机 SSH 书签文件无效；原文件已保留");
function privateFile(files: Files) {
  let here = files.root;
  for (const [i, part] of [".huhu", "local", "ssh-bookmarks.json"].entries()) {
    here = path.join(here, part);
    const entry = lstatSync(here, { throwIfNoEntry: false });
    if (!entry) return;
    if (i === 2) {
      if (!entry.isFile() || entry.nlink !== 1 || entry.size > MAX_BYTES) throw invalidFile();
      return entry;
    }
    if (!entry.isDirectory()) throw invalidFile();
  }
}
function read(files: Files): { library: Library; revision: string | null } {
  const stat = privateFile(files);
  if (!stat) return { library: { version: 1, hosts: [] }, revision: null };
  const f = files.read(FILE);
  if (!f || f.bytes.length > MAX_BYTES) throw invalidFile();
  try {
    const library = State.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(f.bytes)));
    if (
      new Set(library.hosts.map((h) => h.hostId)).size !== library.hosts.length ||
      library.hosts.some((h) => new Set(h.paths).size !== h.paths.length)
    )
      throw invalidFile();
    return { library, revision: f.version };
  } catch {
    throw invalidFile();
  }
}

export function registerSftpBookmarks(
  api: Pick<HuhuApi, "vault" | "defineCapability">,
  sessions: Pick<FileSessions, "get">,
  assertWebWorkbench: (context: CapabilityContext) => unknown,
) {
  const files = api.vault.files;
  function session(context: CapabilityContext, id: string) {
    context.signal.throwIfAborted();
    context.assertCapabilityCurrent?.();
    if (!isWorkbenchCaller(context.caller) || context.delegatedBy)
      throw errors.permissionDenied("本机 SSH 书签仅供工作台");
    if (context.caller !== "desktop") assertWebWorkbench(context);
    const s = sessions.get(id);
    if (s.state !== "ready" || s.source === "external")
      throw errors.permissionDenied("请使用当前已连接的工作台文件会话");
    return s;
  }
  api.defineCapability(
    bindCapability(sshFileBookmarkDescriptors.fileBookmarksGet, (context, { fileSessionId }) => {
      const owner = session(context, fileSessionId);
      const { library } = read(files);
      return { paths: library.hosts.find((h) => h.hostId === owner.hostId)?.paths ?? [] };
    }),
  );
  api.defineCapability(
    bindCapability(
      sshFileBookmarkDescriptors.fileBookmarksSet,
      async (context, { fileSessionId, path: remote, present }) => {
        const original = session(context, fileSessionId);
        const current = () => {
          const now = session(context, fileSessionId);
          if (now.hostId !== original.hostId || now.connectionId !== original.connectionId)
            throw errors.permissionDenied("文件会话连接已改变");
        };
        // Use the Vault's own commit queue: simultaneous windows/hosts cannot erase one another.
        return files.withCommit([FILE], async (write) => {
          current();
          const { library, revision } = read(files);
          const index = library.hosts.findIndex((h) => h.hostId === original.hostId);
          const before = index < 0 ? [] : library.hosts[index]!.paths;
          if (before.includes(remote) === present) return { paths: before };
          const paths = present ? [...before, remote] : before.filter((p) => p !== remote);
          if (paths.length > LIMIT_PATHS || (index < 0 && library.hosts.length >= LIMIT_HOSTS))
            throw errors.invalidInput("本机 SSH 书签已达到上限");
          const hosts = library.hosts.slice();
          if (index < 0) hosts.push({ hostId: original.hostId, paths });
          else if (!paths.length) hosts.splice(index, 1);
          else hosts[index] = { hostId: original.hostId, paths };
          const bytes = Buffer.from(JSON.stringify({ version: 1, hosts }) + "\n");
          if (bytes.length > MAX_BYTES) throw errors.invalidInput("本机 SSH 书签文件过大");
          await write(FILE, bytes, {
            expectedVersion: revision,
            beforeCommit() {
              current();
              privateFile(files);
            },
          });
          return { paths };
        });
      },
    ),
  );
}
