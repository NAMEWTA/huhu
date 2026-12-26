/**
 * 跨模块请求笔记打开文件、定位目录或检索当前 Vault。
 * 请求先存起来（笔记模块可能还没挂载），笔记模块挂载或收到通知后取走。
 */
export type OpenRequest =
  | { kind: "path"; path: string; folder: boolean }
  | { kind: "knowledge-tag"; vaultId: string; tag: string }
  | { kind: "knowledge-search"; vaultId: string; query: string };

type OpenRequestDestination = "notes" | "tasks" | "mail" | "homecli";
const destinations: readonly OpenRequestDestination[] = ["notes", "tasks", "mail", "homecli"];
let requestScope:
  | {
      owner: object;
      revisions: Map<string, number>;
      fullRevision: number;
      allowed(destination: string): boolean;
    }
  | undefined;

const destinationAllowed = (destination: string) => requestScope?.allowed(destination) !== false;

// React can leave an old passive subscription installed briefly after the
// insertion-lifetime source changes. It must neither receive a new intent
// nor suppress queueing until the correct receiver mounts.
let receiverEpoch = 0;
type Receiver<T> = { epoch: number; receive: T };
const receiver = <T>(receive: T): Receiver<T> => ({ epoch: receiverEpoch, receive });
const currentReceivers = <T>(receivers: ReadonlySet<Receiver<T>>) =>
  [...receivers].filter(({ epoch }) => epoch === receiverEpoch).map(({ receive }) => receive);

// These are delivery/navigation intents only. Never discard persisted data,
// a mounted editor, a draft, a receipt, or a durable route at a source fence.
function discardDestination(destination: OpenRequestDestination) {
  if (destination === "notes") {
    pending = null;
    visits = [];
  } else if (destination === "tasks") pendingTask = null;
  else if (destination === "mail") pendingMailDelivery = null;
  else pendingAgentSession = null;
}

export function bindOpenRequestSource(owner: object, allowed: (destination: string) => boolean) {
  for (const destination of destinations) discardDestination(destination);
  const scope = { owner, allowed, revisions: new Map<string, number>(), fullRevision: 0 };
  ++receiverEpoch;
  requestScope = scope;
  return () => {
    if (requestScope !== scope) return;
    ++receiverEpoch;
    for (const destination of destinations) discardDestination(destination);
    requestScope = undefined;
  };
}

export function discardPendingOpenRequests(owner: object, destination?: string) {
  const scope = requestScope;
  if (!scope || scope.owner !== owner) return;
  // Policy/resync invalidates accepted work, not the same provider's
  // mounted receivers. Only bind/release changes their owner epoch.
  if (destination === undefined) {
    ++scope.fullRevision;
  } else {
    scope.revisions.set(destination, (scope.revisions.get(destination) ?? 0) + 1);
  }
  for (const target of destinations) {
    if (destination === undefined || target === destination) discardDestination(target);
  }
}

/** Separate permanent source invalidation from temporary discovery/reconnect visibility. */
export function captureTransientIntentSource(owner: object, destination: string) {
  const scope = requestScope;
  const revision = scope?.revisions.get(destination) ?? 0;
  const fullRevision = scope?.fullRevision ?? 0;
  const allowed = (!scope || scope.owner === owner) && destinationAllowed(destination);
  const sameSource = () =>
    allowed &&
    requestScope === scope &&
    (scope?.fullRevision ?? 0) === fullRevision &&
    (scope?.revisions.get(destination) ?? 0) === revision;
  return { sameSource, canDeliver: () => sameSource() && destinationAllowed(destination) };
}

/** Retain the accepted source across delayed read/leave/import boundaries. */
export function captureOpenRequestSource(owner: object, destination: OpenRequestDestination) {
  return captureTransientIntentSource(owner, destination).canDeliver;
}

// These are session-only identities, never persisted or used as authority.
let visits: string[] = [];
export function rememberNoteVisit(owner: object, path: string) {
  if (requestScope?.owner !== owner || !destinationAllowed("notes")) return;
  visits = [path, ...visits.filter((item) => item !== path)].slice(0, 8);
}
export function recentlyVisitedNotes(owner: object): readonly string[] {
  return requestScope?.owner === owner && destinationAllowed("notes") ? visits : [];
}
export function requestKnowledgeTag(vaultId: string, tag: string) {
  open({ kind: "knowledge-tag", vaultId, tag });
}
let pending: OpenRequest | null = null;
const listeners = new Set<Receiver<(request: OpenRequest) => void>>();

export function requestOpenPath(target: string, literal = false): void {
  const folder = target.endsWith("/");
  open({ kind: "path", path: folder ? target.slice(0, -1) : literal ? target : target.replace(/#.*$/, ""), folder });
}

export function requestKnowledgeSearch(vaultId: string, query: string): void {
  open({ kind: "knowledge-search", vaultId, query });
}

function open(request: OpenRequest): void {
  if (!destinationAllowed("notes")) return;
  pending = request;
  for (const listener of currentReceivers(listeners)) listener(request);
}

export function takeOpenRequest(): OpenRequest | null {
  if (!destinationAllowed("notes")) return null;
  const p = pending;
  pending = null;
  return p;
}

export function onOpenRequest(fn: (request: OpenRequest) => void): () => void {
  const slot = receiver(fn);
  listeners.add(slot);
  return () => listeners.delete(slot);
}

export interface TaskDestination {
  runId: string;
  questionId?: string | undefined;
}

type OpenTask = (id: string, destination?: TaskDestination) => void;
let pendingTask: { id: string; destination: TaskDestination | undefined } | null = null;
const taskListeners = new Set<Receiver<OpenTask>>();

export function requestOpenTask(id: string, destination?: TaskDestination): void {
  if (!destinationAllowed("tasks")) return;
  const live = currentReceivers(taskListeners);
  if (live.length === 0) pendingTask = { id, destination };
  else for (const open of live) open(id, destination);
}

export function onOpenTaskRequest(open: OpenTask): () => void {
  const slot = receiver(open);
  taskListeners.add(slot);
  if (pendingTask !== null && destinationAllowed("tasks")) {
    const { id, destination } = pendingTask;
    pendingTask = null;
    open(id, destination);
  }
  return () => taskListeners.delete(slot);
}

type OpenMailDelivery = { vaultId: string; operationId: string };
let pendingMailDelivery: OpenMailDelivery | null = null;
const mailDeliveryListeners = new Set<Receiver<(request: OpenMailDelivery) => void>>();

export function requestOpenMailDelivery(request: OpenMailDelivery): void {
  if (!destinationAllowed("mail")) return;
  const live = currentReceivers(mailDeliveryListeners);
  if (live.length === 0) pendingMailDelivery = request;
  else for (const open of live) open(request);
}

export function onOpenMailDeliveryRequest(open: (request: OpenMailDelivery) => void): () => void {
  const slot = receiver(open);
  mailDeliveryListeners.add(slot);
  if (pendingMailDelivery && destinationAllowed("mail")) {
    const request = pendingMailDelivery;
    pendingMailDelivery = null;
    open(request);
  }
  return () => mailDeliveryListeners.delete(slot);
}

type AgentSessionRequest = { vaultId: string; spaceId: string; sessionId: string };
let pendingAgentSession: AgentSessionRequest | null = null;
const agentSessionListeners = new Set<Receiver<(request: AgentSessionRequest) => void>>();

export function requestOpenAgentSession(request: AgentSessionRequest): void {
  if (!destinationAllowed("homecli")) return;
  const live = currentReceivers(agentSessionListeners);
  if (live.length === 0) pendingAgentSession = request;
  else for (const open of live) open(request);
}

export function onOpenAgentSessionRequest(open: (request: AgentSessionRequest) => void): () => void {
  const slot = receiver(open);
  agentSessionListeners.add(slot);
  if (pendingAgentSession && destinationAllowed("homecli")) {
    const request = pendingAgentSession;
    pendingAgentSession = null;
    open(request);
  }
  return () => agentSessionListeners.delete(slot);
}
