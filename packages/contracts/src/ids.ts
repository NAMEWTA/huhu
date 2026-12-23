export const ID_PREFIXES = [
  "note",
  "task",
  "run",
  "rule",
  "arun",
  "cap",
  "cmt",
  "space",
  "host",
  "item",
  "src",
  "evd",
  "clm",
  "frag",
  "scope",
  "mem",
  "wiki",
] as const;
export type IdPrefix = (typeof ID_PREFIXES)[number];

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const UNBIASED_LIMIT = 256 - (256 % ALPHABET.length);

function randomSuffix(len: number): string {
  let suffix = "";
  const bytes = new Uint8Array(len);
  while (suffix.length < len) {
    for (const byte of crypto.getRandomValues(bytes.subarray(0, len - suffix.length))) {
      // Discard the incomplete group so each base-36 character is equally likely.
      if (byte < UNBIASED_LIMIT) suffix += ALPHABET[byte % ALPHABET.length];
    }
  }
  return suffix;
}

/** 生成 `<前缀>-<base36 时间戳><4 位随机>`。 */
export function newId(prefix: IdPrefix, now: number = Date.now()): string {
  return `${prefix}-${now.toString(36)}${randomSuffix(4)}`;
}

export function newVaultId(): string {
  return `vault-${randomSuffix(12)}`;
}

export function parseId(id: string): { prefix: IdPrefix; body: string } | null {
  const m = /^([a-z]+)-([0-9a-z]{5,})$/.exec(id);
  if (!m) return null;
  const prefix = m[1] as IdPrefix;
  return (ID_PREFIXES as readonly string[]).includes(prefix) ? { prefix, body: m[2] as string } : null;
}

export function isId(id: string, prefix?: IdPrefix): boolean {
  const p = parseId(id);
  return p !== null && (prefix === undefined || p.prefix === prefix);
}
