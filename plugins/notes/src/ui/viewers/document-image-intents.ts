/** A mounted document's exact local identity. A same-path reentry has a different object. */
export interface DocumentImageSource {
  readonly vaultId: string;
  readonly generation: unknown;
  readonly key: string | null;
  readonly path: string | null;
  readonly active: boolean;
  readonly canRead: boolean;
}

export interface DocumentImageIntent {
  readonly serial: number;
  readonly source: DocumentImageSource;
}

/** Only this document-image overlay owns this local generation. No I/O or permissions are added. */
export class DocumentImageIntents {
  private serial = 0;
  private latest: { intent: DocumentImageIntent; closing: boolean } | undefined;

  matches(captured: DocumentImageSource, current: DocumentImageSource): boolean {
    return captured === current && current.active && current.key !== null && current.path !== null;
  }

  begin(captured: DocumentImageSource, current: DocumentImageSource): DocumentImageIntent | undefined {
    // An old source callback or a revoked capability must not advance the current intent.
    if (!this.matches(captured, current) || !current.canRead) return;
    const intent = { serial: ++this.serial, source: captured };
    this.latest = { intent, closing: false };
    return intent;
  }

  isCurrent(intent: DocumentImageIntent, current: DocumentImageSource): boolean {
    return this.latest?.intent === intent && this.matches(intent.source, current) && current.canRead;
  }

  canRead(intent: DocumentImageIntent, current: DocumentImageSource): boolean {
    return this.isCurrent(intent, current) && this.latest?.closing === false;
  }

  /** During the native closing animation, preserve the display/focus lease but deny any new or late read. */
  beginClose(intent: DocumentImageIntent, current: DocumentImageSource): boolean {
    const latest = this.latest;
    if (!latest || !this.canRead(intent, current)) return false;
    latest.closing = true;
    return true;
  }

  /** Only the same native close completion may navigate or dismiss. */
  finish(intent: DocumentImageIntent, current: DocumentImageSource): boolean {
    if (!this.isCurrent(intent, current) || this.latest?.closing !== true) return false;
    return this.retire(intent);
  }

  /** Cleanup of an abandoned or unauthorized old overlay cannot retire its replacement. */
  retire(intent: DocumentImageIntent): boolean {
    if (this.latest?.intent !== intent) return false;
    this.latest = undefined;
    ++this.serial;
    return true;
  }
}
