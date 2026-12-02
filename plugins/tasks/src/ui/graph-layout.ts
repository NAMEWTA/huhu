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

interface Engine {
  layout(graph: ElkNode): Promise<ElkNode>;
  terminateWorker?(): void;
}
let engine: Promise<Engine> | undefined;
let inWorker = false;

/** 有 Worker 时在 worker 里排版；没有 Worker（测试环境、受限宿主）或 worker 起不来时，回退到同线程的打包版。 */
function open(forceFallback = false): Promise<Engine> {
  engine ??= (async () => {
    if (!forceFallback && typeof Worker !== "undefined") {
      try {
        const worker = new ELK({ workerUrl });
        inWorker = true;
        return worker;
      } catch {
        /* 构造 worker 失败（如内容安全策略）：继续用回退。 */
      }
    }
    inWorker = false;
    const { default: Bundled } = await import("elkjs/lib/elk.bundled.js");
    return new Bundled();
  })();
  return engine;
}

/** 关闭关系图时释放 worker。 */
export async function disposeLayout() {
  const current = engine;
  const worker = inWorker;
  engine = undefined;
  inWorker = false;
  // 同线程回退版没有 worker 可终止。
  if (!worker) return;
  try {
    (await current)?.terminateWorker?.();
  } catch {
    /* worker 已经不在了。 */
  }
}

/** 横排（RIGHT）用于桌面，竖排（DOWN）用于窄屏。 */
export async function layout(ids: readonly string[], edges: readonly DependencyEdge[], node: Size, across: boolean): Promise<Layout> {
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
  let graph: ElkNode;
  try {
    graph = await (await open()).layout(input);
  } catch (cause) {
    // worker 运行中失败：丢掉它，用同线程版本重试一次。
    if (!inWorker) throw cause;
    await disposeLayout();
    graph = await (await open(true)).layout(input);
  }
  // 样条是三次贝塞尔：起点，之后每三个点一段。
  const paths = new Map(
    (graph.edges ?? []).map((edge) => {
      const { startPoint: start, bendPoints = [], endPoint } = edge.sections![0]!;
      const points = [...bendPoints, endPoint];
      let d = `M${start.x} ${start.y}`;
      for (let index = 0; index < points.length; index += 3) d += ` C${points[index]!.x} ${points[index]!.y} ${points[index + 1]!.x} ${points[index + 1]!.y} ${points[index + 2]!.x} ${points[index + 2]!.y}`;
      return [edge.id, d] as const;
    }),
  );
  return { width: graph.width ?? 0, height: graph.height ?? 0, node, at: new Map((graph.children ?? []).map((child) => [child.id, { x: child.x ?? 0, y: child.y ?? 0 }])), paths };
}
