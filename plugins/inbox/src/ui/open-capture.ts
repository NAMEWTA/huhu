import type { EngineClient } from "@huhu/workbench";

/** 定位到某条收集记录；带 image 时表示从那条记录里的这张图返回，要把焦点交还给它。 */
export interface OpenCaptureRequest {
  id: string;
  /** 记录里被点开过的图片路径。 */
  image?: string | undefined;
}

type Listener = (request: OpenCaptureRequest) => void;
const pending = new WeakMap<EngineClient, OpenCaptureRequest>();
const listeners = new WeakMap<EngineClient, Set<Listener>>();

export function requestOpenCapture(engine: EngineClient, id: string, image?: string) {
  const request: OpenCaptureRequest = image === undefined ? { id } : { id, image };
  const active = listeners.get(engine);
  if (!active?.size) pending.set(engine, request);
  else for (const open of active) open(request);
}

export function onOpenCaptureRequest(engine: EngineClient, open: Listener): () => void {
  const active = listeners.get(engine) ?? new Set<Listener>();
  active.add(open);
  listeners.set(engine, active);
  const request = pending.get(engine);
  pending.delete(engine);
  if (request !== undefined) open(request);
  return () => active.delete(open);
}
