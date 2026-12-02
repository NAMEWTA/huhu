// 关系图的分层排版：ELK Layered 在 Web Worker 里跑，不阻塞界面。选项移植自 NextTodo 6d9f9316
// apps/web/src/views/graph-layout.ts。本文件只被 TaskGraphView（懒加载）引用，elkjs 因此不进入首屏。

import ELK, { type ElkNode } from "elkjs/lib/elk-api.js";
import workerUrl from "elkjs/lib/elk-worker.min.js?url";
import type { DependencyEdge } from "../shared/dependency-index.js";
import { edgeKey, type Size } from "./graph-scene.js";

export interface Layout extends Size {
  /** 每个节点的尺寸。 */
  node: Size;
  /** 节点左上角。 */
  at: Map<string, { x: number; y: number }>;
  /** 每条依赖的 SVG 路径，键为 before>after。 */
  paths: Map<string, string>;
}

const WORKER_TIMEOUT_MS = 10_000;

async function layoutInWorker(input: ElkNode, signal: AbortSignal): Promise<ElkNode> {
  const worker = new Worker(workerUrl);
  let rejectLayout: (cause: unknown) => void = () => undefined;
  const failed = new Promise<never>((_, reject) => {
    rejectLayout = reject;
  });
  const abort = () => rejectLayout(signal.reason);
  const onError = (event: ErrorEvent) => {
    event.preventDefault();
    rejectLayout(new Error(event.message || "ELK worker failed to start"));
  };
  const onMessageError = () => rejectLayout(new Error("ELK worker sent an unreadable message"));

  worker.addEventListener("error", onError);
  worker.addEventListener("messageerror", onMessageError);
  signal.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(() => rejectLayout(new Error("ELK worker timed out")), WORKER_TIMEOUT_MS);
  try {
    const elk = new ELK({ workerUrl, workerFactory: () => worker });
    return await Promise.race([failed, elk.layout(input)]);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
    worker.removeEventListener("error", onError);
    worker.removeEventListener("messageerror", onMessageError);
    worker.onmessage = null;
    worker.terminate();
  }
}

async function layoutOnMainThread(input: ElkNode, signal: AbortSignal): Promise<ElkNode> {
  let abort: () => void = () => undefined;
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
  });
  signal.addEventListener("abort", abort, { once: true });
  try {
    return await Promise.race([
      cancelled,
      import("elkjs/lib/elk.bundled.js").then(({ default: Bundled }) => {
        signal.throwIfAborted();
        return new Bundled().layout(input);
      }),
    ]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

/** 横排（RIGHT）用于桌面，竖排（DOWN）用于窄屏。 */
export async function layout(ids: readonly string[], edges: readonly DependencyEdge[], node: Size, across: boolean, signal: AbortSignal): Promise<Layout> {
  const input: ElkNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": across ? "RIGHT" : "DOWN",
      "elk.padding": "[top=24,left=24,bottom=24,right=24]",
      "elk.spacing.nodeNode": across ? "16" : "12",
      "elk.layered.spacing.nodeNodeBetweenLayers": across ? "64" : "44",
      // 现在就能做的放在第一层，无关联的也一样。
      "elk.layered.layering.strategy": "LONGEST_PATH_SOURCE",
      "elk.separateConnectedComponents": "false",
      // 链更直、图更紧凑。
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      // 绕开节点的曲线。
      "elk.edgeRouting": "SPLINES",
      "elk.layered.edgeRouting.splines.mode": "CONSERVATIVE",
    },
    children: ids.map((id) => ({ id, ...node })),
    edges: edges.map((edge) => ({ id: edgeKey(edge), sources: [edge[0]], targets: [edge[1]] })),
  };
  signal.throwIfAborted();
  let graph: ElkNode;
  if (typeof Worker === "undefined") {
    graph = await layoutOnMainThread(input, signal);
  } else {
    try {
      graph = await layoutInWorker(input, signal);
    } catch {
      signal.throwIfAborted();
      graph = await layoutOnMainThread(input, signal);
    }
  }
  signal.throwIfAborted();
  // 样条是三次贝塞尔：起点，之后每三个点一段。
  const paths = new Map(
    (graph.edges ?? []).map((edge) => {
      const section = edge.sections?.[0];
      if (!section) return [edge.id, ""] as const;
      const { startPoint: start, bendPoints = [], endPoint } = section;
      const points = [...bendPoints, endPoint];
      let d = `M${start.x} ${start.y}`;
      if (points.length % 3) return [edge.id, `${d}${points.map(({ x, y }) => ` L${x} ${y}`).join("")}`] as const;
      for (let index = 0; index < points.length; index += 3) d += ` C${points[index]!.x} ${points[index]!.y} ${points[index + 1]!.x} ${points[index + 1]!.y} ${points[index + 2]!.x} ${points[index + 2]!.y}`;
      return [edge.id, d] as const;
    }),
  );
  return { width: graph.width ?? 0, height: graph.height ?? 0, node, at: new Map((graph.children ?? []).map((child) => [child.id, { x: child.x ?? 0, y: child.y ?? 0 }])), paths };
}
