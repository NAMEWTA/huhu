/** 同一资源的读取、校验和提交串行执行，不同资源互不阻塞。 */
export class WriteQueue {
  private readonly tails = new Map<string, Promise<unknown>>();

  async run<T>(id: string, write: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(id) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(write);
    this.tails.set(id, next);
    try {
      return await next;
    } finally {
      if (this.tails.get(id) === next) this.tails.delete(id);
    }
  }

  async drain(id?: string): Promise<void> {
    await Promise.allSettled(id === undefined ? this.tails.values() : [this.tails.get(id)]);
  }
}
