import type { EngineClient, SavePermit } from "@huhu/workbench";
import { useEffectEvent, useLayoutEffect, useMemo } from "react";

type Write = (current: () => boolean, permit?: SavePermit) => Promise<boolean>;

/** A queued request belongs to one mounted editor. Replaying it may see newer
 * committed fields of this document, but can never pick up the next document. */
export class TaskEditorWritePort {
  private listener: Write | null = null;

  bind(write: Write): () => void {
    if (this.listener) throw new Error("任务编辑器写入者已经登记");
    this.listener = write;
    return () => {
      if (this.listener === write) this.listener = null;
    };
  }

  request(permit?: SavePermit): Promise<boolean> {
    const listener = this.listener;
    return listener ? listener(() => this.listener === listener, permit) : Promise.resolve(false);
  }
}

export function useTaskEditorWritePort(engine: EngineClient, identity: string, write: Write) {
  const port = useMemo(() => new TaskEditorWritePort(), [engine, identity]);
  const process = useEffectEvent((current: () => boolean, permit?: SavePermit) => write(current, permit));
  useLayoutEffect(() => port.bind((current, permit) => process(current, permit)), [port]);
  return port;
}
