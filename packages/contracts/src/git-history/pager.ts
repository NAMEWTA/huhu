export type GitHistoryRunner = (
  args: string[],
  input?: string,
) => Promise<{ code: number | null | undefined; stdout: string; stderr?: string }>;

type PageState = Readonly<{ snapshot: string; offset: number; anchor: string; expiresAt: number }>;
export const changedHistory = () => new Error("提交图谱已变化或续页过期，请刷新后按原提交定位。");

/** Bounded server-owned cursor registry. No commit bodies, paths or grants are cached. */
export class GitHistoryPager {
  private readonly entries = new Map<string, PageState>();
  private readonly now: () => number;
  private readonly ttl: number;
  private readonly capacity: number;

  constructor(options: { now?: () => number; ttlMs?: number; capacity?: number } = {}) {
    this.now = options.now ?? Date.now;
    this.ttl = options.ttlMs ?? 5 * 60 * 1000;
    this.capacity = options.capacity ?? 256;
    if (
      !Number.isSafeInteger(this.ttl) ||
      this.ttl <= 0 ||
      this.ttl > 5 * 60 * 1000 ||
      !Number.isSafeInteger(this.capacity) ||
      this.capacity < 1 ||
      this.capacity > 256
    )
      throw new Error("提交图谱续页配置无效。");
  }

  read(cursor: string, snapshot: string): PageState {
    const state = this.entries.get(cursor);
    if (!state || state.expiresAt <= this.now() || state.snapshot !== snapshot) throw changedHistory();
    return state;
  }

  issue(snapshot: string, offset: number, anchor: string): string {
    if (!Number.isSafeInteger(offset) || offset < 1) throw changedHistory();
    const now = this.now();
    for (const [key, state] of this.entries) if (state.expiresAt <= now) this.entries.delete(key);
    while (this.entries.size >= this.capacity) this.entries.delete(this.entries.keys().next().value!);
    const id = crypto.randomUUID();
    this.entries.set(id, { snapshot, offset, anchor, expiresAt: now + this.ttl });
    return id;
  }
}

export type GitHistoryPageProof = { scope: string; canContinue: boolean };
export type GitHistoryPageOwner = {
  pager: GitHistoryPager;
  /** Re-check the existing authorization and actual Git project for every sample. */
  current(): Promise<GitHistoryPageProof>;
};

/** Read only Git's existing metadata about the selected project; never open a metadata file. */
export async function gitHistoryProjectScope(git: GitHistoryRunner, owner: readonly unknown[]): Promise<string> {
  const result = await git([
    "--no-replace-objects",
    "--no-optional-locks",
    "--literal-pathspecs",
    "rev-parse",
    "--path-format=absolute",
    "--show-toplevel",
    "--git-dir",
    "--git-common-dir",
  ]);
  const directories = result.stdout.replace(/\r?\n$/u, "").split(/\r?\n/u);
  if (
    result.code !== 0 ||
    directories.length !== 3 ||
    directories.some((directory) => !directory || /[\r\n\0]/u.test(directory))
  )
    throw changedHistory();
  return JSON.stringify([owner, directories]);
}
