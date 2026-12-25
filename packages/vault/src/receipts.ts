const TTL_MS = 10_000;

/** 自写回执：监听器收到事件后用 `consume` 识别并过滤自己写入造成的回声。 */
export class ReceiptLog {
  private readonly temporaryFiles = new Set<string>();
  private readonly map = new Map<string, { version: string; at: number }[]>();
  private readonly removalListeners = new Set<(path: string) => void>();
  // Only an in-process mutation fence, never a receipt or file identity.
  private observationToken = Symbol();

  get observationRevision(): symbol {
    return this.observationToken;
  }

  /** Conservative eligibility only. Do not prune expired records or call the
   * clock while preparing a private native snapshot. */
  hasAnyObservationReceipt(path: string): boolean {
    return this.temporaryFiles.has(path) || this.map.has(path);
  }

  constructor(private readonly now: () => number = Date.now) {}

  trackTemporaryFile(path: string): () => void {
    this.temporaryFiles.add(path);
    this.observationToken = Symbol();
    return () => {
      if (this.temporaryFiles.delete(path)) this.observationToken = Symbol();
    };
  }

  isTemporaryFile(path: string): boolean {
    return this.temporaryFiles.has(path);
  }

  onRemoval(listener: (path: string) => void): () => void {
    this.removalListeners.add(listener);
    return () => this.removalListeners.delete(listener);
  }

  recordRemoval(path: string): void {
    this.observationToken = Symbol();
    for (const entry of this.map.keys()) {
      if (entry === path || entry.startsWith(path + "/")) this.map.delete(entry);
    }
    for (const listener of this.removalListeners) listener(path);
  }

  record(path: string, version: string): void {
    const list = this.map.get(path) ?? [];
    list.push({ version, at: this.now() });
    this.map.set(path, list);
    this.observationToken = Symbol();
  }

  forget(path: string, version: string): void {
    const list = this.map.get(path);
    if (!list) return;
    const i = list.findIndex((r) => r.version === version);
    if (i >= 0) {
      list.splice(i, 1);
      this.observationToken = Symbol();
    }
    if (list.length === 0 && this.map.delete(path)) this.observationToken = Symbol();
  }

  /** 在读取内容前排除没有待匹配回执的路径。读取完成时仍由 consume 复核时效。 */
  hasPending(path: string): boolean {
    const list = this.map.get(path);
    if (!list) return false;
    const t = this.now();
    if (list.some((r) => t - r.at < TTL_MS)) return true;
    this.map.delete(path);
    this.observationToken = Symbol();
    return false;
  }

  /** 当前文件版本与某条未过期回执匹配则消耗它并返回 true。 */
  consume(path: string, version: string): boolean {
    const list = this.map.get(path);
    if (!list) return false;
    const t = this.now();
    this.observationToken = Symbol();
    const fresh = list.filter((r) => t - r.at < TTL_MS);
    const i = fresh.findIndex((r) => r.version === version);
    if (i < 0) {
      if (fresh.length) this.map.set(path, fresh);
      else this.map.delete(path);
      return false;
    }
    fresh.splice(i, 1);
    if (fresh.length) this.map.set(path, fresh);
    else this.map.delete(path);
    return true;
  }
}
