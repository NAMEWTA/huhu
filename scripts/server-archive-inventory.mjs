import { execFileSync } from "node:child_process";
import path from "node:path";

const posix = path.posix;
const decoder = new TextDecoder("utf-8", { fatal: true });

/** GNU tar --quoting-style=c emits an unambiguous quoted filename for every entry. */
function quoted(input) {
  if (!input.startsWith('"')) throw new Error("Invalid quoted tar entry");
  const chunks = [];
  let cursor = 1;
  while (cursor < input.length) {
    const ch = input[cursor++];
    if (ch === '"') return { value: decoder.decode(Buffer.concat(chunks)), tail: input.slice(cursor) };
    if (ch !== "\\") {
      // Locale C emits non-ASCII path bytes as octal escapes.
      chunks.push(Buffer.from(ch));
      continue;
    }
    const octal = input.slice(cursor).match(/^[0-7]{1,3}/)?.[0];
    if (octal) {
      const value = Number.parseInt(octal, 8);
      if (value > 255) throw new Error("Invalid tar path byte");
      chunks.push(Buffer.from([value]));
      cursor += octal.length;
      continue;
    }
    const escape = input[cursor++];
    const escapes = { '"': '"', "\\": "\\", a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };
    if (!Object.hasOwn(escapes, escape)) throw new Error("Unknown tar path escape");
    chunks.push(Buffer.from(escapes[escape]));
  }
  throw new Error("Unterminated tar path");
}
function ordinaryPath(value) {
  return value && !/[\\\p{Cc}]/u.test(value) && !value.startsWith("/");
}
function entryPath(value, directory) {
  const clean = directory && value.endsWith("/") ? value.slice(0, -1) : value;
  if (!ordinaryPath(clean) || clean.split("/").some((part) => !part || part === "." || part === ".."))
    throw new Error(`Invalid archive entry: ${clean}`);
  return clean;
}
function desktopArtifact(name) {
  const segments = name.split("/");
  return (
    segments.some((part) =>
      /^(?:desktop\.html|app\.asar(?:\.unpacked)?|electron(?:-builder|-vite)?(?:@[^/]+)?|app-builder-lib(?:@[^/]+)?|@electron(?:\+[^/]+)?|@huhu\+desktop(?:@[^/]+)?)$/i.test(
        part,
      ),
    ) || /(?:^|\/)@huhu\/desktop(?:\/|$)|(?:^|\/)out\/(?:main|preload)(?:\/|$)/i.test(name)
  );
}

/** Build the complete archive's canonical typed tree before reading any file content. */
export function serverArchiveInventory(archive) {
  const listing = execFileSync(
    "tar",
    ["--list", "--verbose", "--numeric-owner", "--full-time", "--quoting-style=c", "--gzip", "--file", archive],
    {
      encoding: "utf8",
      env: { ...process.env, LC_ALL: "C", TZ: "UTC" },
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  const entries = new Map();
  for (const line of listing.split("\n").filter(Boolean)) {
    const match = line.match(
      /^([-dlh])([rwxstST-]{9})\s+\d+\/\d+\s+(\d+)\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?\s+(.+)$/,
    );
    if (!match) throw new Error("Unsupported archive entry type or metadata");
    const [, type, mode, rawSize, field] = match;
    const size = Number(rawSize);
    if (!Number.isSafeInteger(size) || size < 0) throw new Error("Invalid archive entry size");
    const { value, tail } = quoted(field);
    const name = entryPath(value, type === "d");
    if (entries.has(name)) throw new Error(`Duplicate archive path: ${name}`);
    const linkPrefix = type === "l" ? " -> " : type === "h" ? " link to " : "";
    let link;
    if (linkPrefix) {
      if (!tail.startsWith(linkPrefix)) throw new Error(`Missing archive link target: ${name}`);
      const parsed = quoted(tail.slice(linkPrefix.length));
      if (parsed.tail || !ordinaryPath(parsed.value)) throw new Error(`Invalid archive link target: ${name}`);
      link = parsed.value;
    } else if (tail) throw new Error(`Unexpected archive entry metadata: ${name}`);
    const kind = type === "d" ? "directory" : type === "l" ? "symlink" : type === "h" ? "hardlink" : "file";
    entries.set(name, { name, kind, size, mode, link });
  }
  const prefix = entries.keys().next().value?.split("/")[0];
  if (
    !prefix ||
    !/^HUHU-[0-9][0-9A-Za-z.-]*-server-linux-amd64$/.test(prefix) ||
    entries.get(prefix)?.kind !== "directory"
  )
    throw new Error("Invalid server archive root");
  const within = (name) => name === prefix || name.startsWith(prefix + "/");
  for (const [name, item] of entries) {
    if (!within(name) || (name !== prefix && entries.get(posix.dirname(name))?.kind !== "directory"))
      throw new Error(`Invalid server archive tree: ${name}`);
    if (desktopArtifact(name)) throw new Error(`Standalone server contains Desktop dependency: ${name}`);
    if (item.kind === "symlink" || item.kind === "hardlink") {
      // A pnpm symlink is relative to its containing directory; a GNU tar hardlink is archive-root relative.
      const target =
        item.kind === "symlink"
          ? posix.normalize(posix.join(posix.dirname(name), item.link))
          : posix.normalize(item.link);
      if (!within(target) || desktopArtifact(target))
        throw new Error(`Archive link outside permitted package tree: ${name}`);
      item.target = target;
    }
  }
  // Resolve even nested pnpm symlink targets through the validated tree. A link cannot introduce a new name.
  function resolve(name, active = new Set()) {
    if (!within(name) || active.has(name)) throw new Error(`Invalid archive link: ${name}`);
    active.add(name);
    const segments = name.split("/");
    for (let index = 1; index <= segments.length; index++) {
      const entry = entries.get(segments.slice(0, index).join("/"));
      if (!entry) throw new Error(`Missing archive link destination: ${name}`);
      const rest = segments.slice(index);
      if (entry.kind === "symlink" || entry.kind === "hardlink") {
        if (entry.kind === "hardlink" && rest.length) throw new Error(`Invalid hardlink parent: ${name}`);
        const resolved = resolve(rest.length ? posix.join(entry.target, ...rest) : entry.target, active);
        if (entry.kind === "hardlink" && resolved.kind !== "file")
          throw new Error(`Hardlink is not a regular file: ${name}`);
        return resolved;
      }
      if (rest.length && entry.kind !== "directory") throw new Error(`Invalid archive parent: ${name}`);
      if (!rest.length) return entry;
    }
    throw new Error(`Invalid archive link: ${name}`);
  }
  for (const entry of entries.values()) if (entry.target) resolve(entry.name);
  return { prefix, entries };
}
