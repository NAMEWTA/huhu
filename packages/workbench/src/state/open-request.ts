/**
 * 跨模块请求笔记打开文件、定位目录或检索当前 Vault。
 * 请求先存起来（笔记模块可能还没挂载），笔记模块挂载或收到通知后取走。
 */
export type OpenRequest = { kind: "path"; path: string; folder: boolean; origin?: OpenOrigin | undefined } | { kind: "knowledge-search"; vaultId: string; query: string };

/**
 * 打开请求的来源。目标模块据此把「返回」交还给来源，而不必认识来源模块的内部：
 * 来源提供返回按钮的名称和一个 restore，restore 负责回到来源界面并把焦点还给触发它的那个位置，
 * 返回的 Promise 解析为来源界面里同一张图（没有则 null），目标模块用它做共享图片过渡的另一端。
 */
export interface OpenOrigin {
  /** 来源所在的 Vault。目标模块只在同一 Vault 里使用它。 */
  vaultId: string;
  /** 返回动作的名称，例如「返回收集记录」。 */
  backLabel: string;
  restore(): Promise<HTMLImageElement | null>;
}

let pending: OpenRequest | null = null;
const listeners = new Set<(request: OpenRequest) => void>();

export function requestOpenPath(target: string, literal = false, origin?: OpenOrigin): void {
  const folder = target.endsWith("/");
  open({ kind: "path", path: folder ? target.slice(0, -1) : literal ? target : target.replace(/#.*$/, ""), folder, ...(origin && !folder && { origin }) });
}

export function requestKnowledgeSearch(vaultId: string, query: string): void {
  open({ kind: "knowledge-search", vaultId, query });
}

function open(request: OpenRequest): void {
  pending = request;
  for (const listener of listeners) listener(request);
}

export function takeOpenRequest(): OpenRequest | null {
  const p = pending;
  pending = null;
  return p;
}

export function onOpenRequest(fn: (request: OpenRequest) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export interface TaskDestination {
  runId: string;
  questionId?: string | undefined;
}

type OpenTask = (id: string, destination?: TaskDestination) => void;
let pendingTask: { id: string; destination: TaskDestination | undefined } | null = null;
const taskListeners = new Set<OpenTask>();

export function requestOpenTask(id: string, destination?: TaskDestination): void {
  if (taskListeners.size === 0) pendingTask = { id, destination };
  else for (const open of taskListeners) open(id, destination);
}

export function onOpenTaskRequest(open: OpenTask): () => void {
  taskListeners.add(open);
  if (pendingTask !== null) {
    const { id, destination } = pendingTask;
    pendingTask = null;
    open(id, destination);
  }
  return () => taskListeners.delete(open);
}

type OpenMailDelivery = { vaultId: string; operationId: string };
let pendingMailDelivery: OpenMailDelivery | null = null;
const mailDeliveryListeners = new Set<(request: OpenMailDelivery) => void>();

export function requestOpenMailDelivery(request: OpenMailDelivery): void {
  if (mailDeliveryListeners.size === 0) pendingMailDelivery = request;
  else for (const open of mailDeliveryListeners) open(request);
}

export function onOpenMailDeliveryRequest(open: (request: OpenMailDelivery) => void): () => void {
  mailDeliveryListeners.add(open);
  if (pendingMailDelivery) {
    const request = pendingMailDelivery;
    pendingMailDelivery = null;
    open(request);
  }
  return () => mailDeliveryListeners.delete(open);
}

type AgentSessionRequest = { vaultId: string; spaceId: string; sessionId: string };
let pendingAgentSession: AgentSessionRequest | null = null;
const agentSessionListeners = new Set<(request: AgentSessionRequest) => void>();

export function requestOpenAgentSession(request: AgentSessionRequest): void {
  if (agentSessionListeners.size === 0) pendingAgentSession = request;
  else for (const open of agentSessionListeners) open(request);
}

export function onOpenAgentSessionRequest(open: (request: AgentSessionRequest) => void): () => void {
  agentSessionListeners.add(open);
  if (pendingAgentSession) {
    const request = pendingAgentSession;
    pendingAgentSession = null;
    open(request);
  }
  return () => agentSessionListeners.delete(open);
}
