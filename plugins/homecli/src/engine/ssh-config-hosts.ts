import { open, glob } from "node:fs/promises";
import path from "node:path";

// Read the OpenSSH selection list only. OpenSSH itself resolves the selected alias at connection time.
export async function sshConfigHosts(home: string): Promise<string[]> {
  const directory = path.join(home, ".ssh");
  const hosts = new Set<string>();
  const active = new Set<string>();
  let files = 0;

  async function read(file: string, depth: number): Promise<void> {
    if (depth > 16 || active.has(file) || ++files > 128) return;
    active.add(file);
    try {
      const handle = await open(file, "r");
      let text: string;
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size > 256 * 1024) return;
        const bytes = Buffer.alloc(stat.size);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        text = bytes.toString("utf8", 0, bytesRead);
      } finally {
        await handle.close();
      }
      for (const line of text.split(/\r?\n/u)) {
        const match = /^\s*(host|include)(?:\s*=\s*|\s+)(.*)$/iu.exec(line);
        if (!match) continue;
        const values = (match[2]!.match(/"[^"]*"|[^\s#"]+|#.*$/gu) ?? [])
          .filter((value) => !value.startsWith("#"))
          .map((value) => value.replace(/^"|"$/gu, ""));
        if (match[1]!.toLowerCase() === "host") {
          for (const value of values) if (/^[a-z0-9_][a-z0-9_.-]*$/iu.test(value)) hosts.add(value);
          continue;
        }
        for (const value of values) {
          const resolved = value.startsWith("~/") ? path.resolve(home, value.slice(2)) : path.resolve(directory, value);
          if (!/[*?[]/u.test(resolved)) await read(resolved, depth + 1);
          else
            for await (const include of glob(resolved)) {
              if (files >= 128) break;
              await read(include, depth + 1);
            }
        }
      }
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        !["ENOENT", "EACCES", "EPERM", "ENOTDIR"].includes(String(error.code))
      )
        throw error;
    } finally {
      active.delete(file);
    }
  }

  await read(path.join(directory, "config"), 0);
  return [...hosts].sort();
}
