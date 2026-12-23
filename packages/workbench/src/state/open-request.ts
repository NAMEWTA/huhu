/**
 * 跨模块请求笔记打开文件、定位目录或检索当前 Vault。
 * 请求先存起来（笔记模块可能还没挂载），笔记模块挂载或收到通知后取走。
 */
export type OpenRequest =
  | { kind: "path"; path: string; folder: boolean }
  | { kind: "knowledge-search"; vaultId: string; query: string };

let pending: OpenRequest | null = null;
const listeners = new Set<(request: OpenRequest) => void>();

export function requestOpenPath(target: string, literal = false): void {
  const folder = target.endsWith("/");
  open({ kind: "path", path: folder ? target.slice(0, -1) : literal ? target : target.replace(/#.*$/, ""), folder });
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
