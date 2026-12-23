import { randomBytes, randomUUID } from "node:crypto";
import { errors, type AccessKeyPurpose } from "@huhu/contracts";
import { TokenTable } from "./tokens.js";

interface FailureLimit {
  readonly attempts: number;
  readonly windowMs: number;
}

export interface WebSessionPolicy {
  readonly ttlMs: number;
  readonly maxSessionsPerKey: number;
  readonly maxSessions: number;
  readonly failuresPerAddress: FailureLimit;
  readonly failuresGlobal: FailureLimit;
}

export interface AuthenticatedAccessKey {
  readonly id: string;
  readonly purpose: AccessKeyPurpose;
  /** GatewayTokens aborts this lifetime after persisting revocation. */
  readonly signal: AbortSignal;
}

export interface WebSessionsOptions {
  readonly vaultId: string;
  readonly vaultInstance: string;
  readonly policy: WebSessionPolicy;
  /** Resolve a bearer against the sole Key store at login time. */
  authenticateKey(bearer: string): AuthenticatedAccessKey | null;
  sessionsChanged?(keyId: string): void;
}

export interface WebSessionPrincipal {
  readonly caller: `web:${string}`;
  readonly subject: string;
  readonly sessionId: string;
  readonly vaultId: string;
  readonly vaultInstance: string;
  readonly generation: string;
  readonly origin: string;
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly signal: AbortSignal;
}

export interface WebSessionLogin {
  /** The canonical origin admitted by this public listener. */
  readonly origin: string;
  /** The socket address supplied by the listener. */
  readonly remoteAddress: string | undefined;
  readonly webKey?: string | undefined;
  readonly previousToken?: string | undefined;
}

export type WebSessionLoginResult =
  | { ok: true; token: string; principal: WebSessionPrincipal }
  | { ok: false; status: 401; reason: "invalid-key" }
  | { ok: false; status: 429; reason: "rate-limited"; retryAfter: number }
  | { ok: false; status: 429; reason: "session-capacity" }
  | { ok: false; status: 503; reason: "generation-closed" };

export interface WebSessionGeneration {
  readonly generation: string;
  login(request: WebSessionLogin): WebSessionLoginResult;
  authenticate(token: string | undefined): WebSessionPrincipal | null;
  /** For trusted Engine code that already received an authenticated caller and subject. */
  principal(caller: string, subject: string): WebSessionPrincipal | null;
  logout(token: string | undefined): boolean;
  close(): void;
}

type Generation = { id: string; sessions: Set<Session> };
type Session = {
  generation: Generation;
  principal: WebSessionPrincipal;
  controller: AbortController;
  timer?: ReturnType<typeof setTimeout>;
};

type LoginFailure = { address: string | undefined; at: number };
const sessionToken = /^[A-Za-z0-9_-]{43}$/;
const maxTimerDelay = 2 ** 31 - 1;

/** One Vault owns the limits, and each listener only admits or ends its own sessions. */
export class WebSessions {
  private readonly policy: WebSessionPolicy;
  private readonly generations = new Map<string, Generation>();
  private readonly sessions = new Map<string, Session>();
  private readonly byKey = new Map<string, Set<Session>>();
  private readonly failures: LoginFailure[] = [];
  private closed = false;

  constructor(private readonly options: WebSessionsOptions) {
    const { ttlMs, maxSessionsPerKey, maxSessions, failuresPerAddress, failuresGlobal } = options.policy;
    const limits = [
      ttlMs,
      maxSessionsPerKey,
      maxSessions,
      failuresPerAddress.attempts,
      failuresPerAddress.windowMs,
      failuresGlobal.attempts,
      failuresGlobal.windowMs,
    ];
    if (limits.some((value) => !Number.isSafeInteger(value) || value <= 0)) {
      throw new RangeError("Web session limits must be positive safe integers");
    }
    this.policy = {
      ttlMs,
      maxSessionsPerKey,
      maxSessions,
      failuresPerAddress: { ...failuresPerAddress },
      failuresGlobal: { ...failuresGlobal },
    };
  }

  openGeneration(id: string): WebSessionGeneration {
    if (this.closed) throw errors.engineClosing();
    if (this.generations.has(id)) throw new Error("Web listener generation already registered");
    const generation: Generation = { id, sessions: new Set() };
    this.generations.set(id, generation);
    return {
      generation: id,
      login: (request) => this.login(generation, request),
      authenticate: (token) => this.find(generation, token)?.principal ?? null,
      principal: (caller, subject) => {
        for (const session of this.byKey.get(subject) ?? []) {
          if (session.generation === generation && session.principal.caller === caller) {
            return this.current(session)?.principal ?? null;
          }
        }
        return null;
      },
      logout: (token) => {
        const session = this.find(generation, token);
        if (!session) return false;
        session.controller.abort();
        return true;
      },
      close: () => this.closeGeneration(generation),
    };
  }

  countForKey(keyId: string): number {
    let count = 0;
    for (const session of this.byKey.get(keyId) ?? []) if (this.current(session)) count++;
    return count;
  }

  close(): void {
    this.closed = true;
    for (const generation of this.generations.values()) this.closeGeneration(generation);
    this.failures.length = 0;
  }

  private closeGeneration(generation: Generation): void {
    if (!this.generationActive(generation)) return;
    this.generations.delete(generation.id);
    for (const session of generation.sessions) session.controller.abort();
  }

  private generationActive(generation: Generation): boolean {
    return this.generations.get(generation.id) === generation;
  }

  private login(generation: Generation, request: WebSessionLogin): WebSessionLoginResult {
    if (!this.generationActive(generation)) return { ok: false, status: 503, reason: "generation-closed" };
    const now = performance.now();
    const retryAfter = this.loginRetryAfter(request.remoteAddress, now);
    if (retryAfter > 0) return { ok: false, status: 429, reason: "rate-limited", retryAfter };
    const key = request.webKey ? this.options.authenticateKey(request.webKey) : null;
    if (key?.purpose !== "web" || key.signal.aborted) {
      this.failures.push({ address: request.remoteAddress, at: now });
      return { ok: false, status: 401, reason: "invalid-key" };
    }

    const createdAt = Date.now();
    for (const session of this.sessions.values()) {
      if (session.principal.expiresAt <= createdAt) session.controller.abort();
    }
    if (!this.generationActive(generation)) return { ok: false, status: 503, reason: "generation-closed" };
    if (key.signal.aborted) return { ok: false, status: 401, reason: "invalid-key" };
    if (this.sessions.size >= this.policy.maxSessions) return { ok: false, status: 429, reason: "session-capacity" };

    const { id: keyId, signal: keyLifetime } = key;
    const previous = this.find(generation, request.previousToken, createdAt);
    const replaced = previous?.principal.origin === request.origin ? previous : undefined;
    const siblings = this.byKey.get(keyId) ?? new Set<Session>();
    const oldest =
      siblings.size >= this.policy.maxSessionsPerKey && (!replaced || !siblings.has(replaced))
        ? siblings.values().next().value
        : undefined;

    const token = randomBytes(32).toString("base64url");
    const sessionId = randomUUID();
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, keyLifetime]);
    const principal = Object.freeze<WebSessionPrincipal>({
      caller: `web:${sessionId}`,
      subject: keyId,
      sessionId,
      vaultId: this.options.vaultId,
      vaultInstance: this.options.vaultInstance,
      generation: generation.id,
      origin: request.origin,
      createdAt,
      expiresAt: createdAt + this.policy.ttlMs,
      signal,
    });
    const hash = TokenTable.hashHex(token);
    const session: Session = { generation, principal, controller };
    this.sessions.set(hash, session);
    this.byKey.set(keyId, siblings);
    siblings.add(session);
    generation.sessions.add(session);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(session.timer);
        this.sessions.delete(hash);
        generation.sessions.delete(session);
        siblings.delete(session);
        if (!siblings.size) this.byKey.delete(keyId);
        this.options.sessionsChanged?.(keyId);
      },
      { once: true },
    );
    this.scheduleExpiry(session, this.policy.ttlMs);

    // A failed login leaves the cookie's session intact. Once admitted, replace it even across Web Keys.
    replaced?.controller.abort();
    oldest?.controller.abort();
    if (!this.generationActive(generation)) return { ok: false, status: 503, reason: "generation-closed" };
    if (signal.aborted) return { ok: false, status: 401, reason: "invalid-key" };
    this.options.sessionsChanged?.(keyId);
    return { ok: true, token, principal };
  }

  private find(generation: Generation, token: string | undefined, now = Date.now()): Session | undefined {
    if (!token || !sessionToken.test(token)) return undefined;
    const session = this.sessions.get(TokenTable.hashHex(token));
    if (!session || session.generation !== generation) return undefined;
    return this.current(session, now);
  }

  private current(session: Session, now = Date.now()): Session | undefined {
    if (session.principal.expiresAt <= now) session.controller.abort();
    return session.principal.signal.aborted ? undefined : session;
  }

  private scheduleExpiry(session: Session, remaining: number): void {
    const delay = Math.min(remaining, maxTimerDelay);
    session.timer = setTimeout(() => {
      if (remaining > delay) this.scheduleExpiry(session, remaining - delay);
      else session.controller.abort();
    }, delay);
    session.timer.unref();
  }

  private loginRetryAfter(address: string | undefined, now: number): number {
    const { failuresPerAddress: perAddress, failuresGlobal: global } = this.policy;
    const oldest = now - Math.max(perAddress.windowMs, global.windowMs);
    let expired = 0;
    while (expired < this.failures.length && this.failures[expired]!.at <= oldest) expired++;
    if (expired) this.failures.splice(0, expired);

    let globalCount = 0;
    let addressCount = 0;
    let firstGlobal: number | undefined;
    let firstAddress: number | undefined;
    for (const failure of this.failures) {
      if (failure.at > now - global.windowMs) {
        firstGlobal ??= failure.at;
        globalCount++;
      }
      if (failure.address === address && failure.at > now - perAddress.windowMs) {
        firstAddress ??= failure.at;
        addressCount++;
      }
    }

    // Failed requests are added only below the global limit, so retained addresses are bounded by both windows.
    const globalWait = globalCount >= global.attempts ? firstGlobal! + global.windowMs - now : 0;
    const addressWait = addressCount >= perAddress.attempts ? firstAddress! + perAddress.windowMs - now : 0;
    return Math.ceil(Math.max(globalWait, addressWait) / 1_000);
  }
}
