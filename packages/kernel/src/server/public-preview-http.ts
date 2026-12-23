import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { errors } from "@huhu/contracts";
import {
  MAX_PREVIEW_FILE_BYTES,
  MAX_PREVIEW_RESOURCES,
  mimeFor,
  normalizeRelPath,
  previewCsp,
  readAsset,
  resolvePreviewPath,
  versionOf,
} from "@huhu/vault";
import type { PublicIngressMatch } from "./public-ingress.js";
import type { WebSessionPrincipal } from "./web-sessions.js";

const maxGrants = 200;
const grantDurationMs = 10 * 60 * 1_000;
// Use the response's own origin even on LAN listeners bound to literal IP addresses.
const contentSecurityPolicy = previewCsp({ resourceSource: "'self'", frameAncestors: "'self'", sandbox: true });

type SavePreview = { path: string; expectedVersion: string; resources?: readonly string[] | undefined };
type PreviewActor = { caller: string; subject: string };
type ResolvedAsset = { requested: string; rel: string; mime: string };
type PinnedAsset = ResolvedAsset & { version: string };
type Grant = {
  entry: PinnedAsset;
  assets: Map<string, PinnedAsset>;
  principal: WebSessionPrincipal;
  expiresAt: number;
};

export interface PublicHtmlPreviewOptions {
  root: string;
  /** Trusted lookup against the current public generation. Caller and subject are supplied by Dispatcher. */
  session(caller: string, subject: string): WebSessionPrincipal | null;
  /** Re-read the current KnowledgeAccess policy for this authenticated principal and path. */
  allowPath(principal: WebSessionPrincipal, path: string): boolean;
  now?: () => number;
}

const previewPath = (relative: string) => "/" + relative.split("/").map(encodeURIComponent).join("/");
const unavailable = () => errors.notFound("预览文件不存在或不可访问");
const html = (mime: string) => mime.startsWith("text/html;");
const companion = (mime: string) =>
  /^(?:image|font|audio|video)\//.test(mime) || mime.startsWith("text/css;") || mime.startsWith("text/javascript;");

/** Owns saved-version previews for one Vault. The opaque HTTP surface needs only the resulting nonce. */
export class PublicHtmlPreviews {
  private readonly grants = new Map<string, Grant>();
  private readonly now: () => number;

  constructor(private readonly options: PublicHtmlPreviewOptions) {
    this.now = options.now ?? Date.now;
  }

  grant(actor: PreviewActor, input: SavePreview): { url: string; expiresAt: string } {
    const principal = this.options.session(actor.caller, actor.subject);
    if (
      !principal ||
      principal.caller !== actor.caller ||
      principal.subject !== actor.subject ||
      !this.live(principal)
    ) {
      throw errors.permissionDenied("当前 Web 会话");
    }
    const resources = input.resources ?? [];
    if (resources.length > MAX_PREVIEW_RESOURCES) throw errors.invalidInput("预览资源过多");

    const entry = this.resolve(principal, previewPath(normalizeRelPath(input.path)));
    if (!html(entry.mime)) throw errors.invalidInput("仅支持已保存的 HTML 预览");
    const document = this.read(entry, "GET");
    const currentVersion = versionOf(document.bytes);
    if (currentVersion !== input.expectedVersion) throw errors.versionConflict(currentVersion);

    const pinnedEntry = { ...entry, version: document.version };
    const assets = new Map([[entry.requested, pinnedEntry]]);
    for (const relative of resources) {
      const asset = this.resolve(principal, previewPath(normalizeRelPath(relative)));
      if (assets.has(asset.requested)) continue;
      if (!companion(asset.mime)) throw errors.invalidInput("不支持该预览资源类型");
      assets.set(asset.requested, { ...asset, version: this.read(asset, "HEAD").version });
    }

    const now = this.now();
    const expiresAt = Math.min(principal.expiresAt, now + grantDurationMs);
    if (principal.signal.aborted || expiresAt <= now) throw errors.permissionDenied("当前 Web 会话");
    for (const [nonce, grant] of this.grants) {
      if (grant.expiresAt <= now || grant.principal.signal.aborted) this.grants.delete(nonce);
    }
    if (this.grants.size >= maxGrants) {
      const oldest = this.grants.keys().next();
      if (!oldest.done) this.grants.delete(oldest.value);
    }
    const nonce = randomBytes(16).toString("hex");
    this.grants.set(nonce, { entry: pinnedEntry, assets, principal, expiresAt });
    return { url: `/preview/${nonce}${previewPath(entry.requested)}`, expiresAt: new Date(expiresAt).toISOString() };
  }

  close(): void {
    this.grants.clear();
  }

  readonly handle = (req: IncomingMessage, res: ServerResponse, ingress: PublicIngressMatch): void => {
    const headers = {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    };
    const refused = (status = 404) => {
      res.writeHead(status, {
        ...headers,
        "content-type": "text/plain; charset=utf-8",
        ...(status === 405 && { allow: "GET, HEAD" }),
      });
      res.end(req.method === "HEAD" ? undefined : status === 405 ? "方法不受支持" : "预览不可用");
    };
    const method = req.method;
    if (method !== "GET" && method !== "HEAD") return refused(405);
    const route = /^\/preview\/([a-f0-9]{32})(\/.+)$/.exec(req.url?.split("?", 1)[0] ?? "");
    if (!route) return refused();
    const nonce = route[1]!;
    const grant = this.grants.get(nonce);
    if (!grant || grant.principal.generation !== ingress.generation) return refused();
    if (grant.expiresAt <= this.now() || !this.live(grant.principal)) {
      this.grants.delete(nonce);
      return refused();
    }

    try {
      const target = this.resolve(grant.principal, route[2]!);
      const authorized = grant.assets.get(target.requested);
      if (!authorized || authorized.rel !== target.rel) return refused();

      // A new save invalidates the whole preview, including requests for its former companion resources.
      if (authorized !== grant.entry) {
        const entry = this.resolve(grant.principal, previewPath(grant.entry.requested));
        if (entry.rel !== grant.entry.rel) return refused();
        this.read(grant.entry, "HEAD", grant.entry.version);
      }
      const result = this.read(authorized, method, authorized.version);
      if (grant.expiresAt <= this.now() || !this.live(grant.principal)) return refused();

      res.writeHead(200, {
        ...headers,
        "content-type": target.mime,
        "content-length": String(result.size),
        "content-security-policy": contentSecurityPolicy,
        "cross-origin-resource-policy": "cross-origin",
        ...(!html(target.mime) &&
          req.headers.origin === "null" && {
            "access-control-allow-origin": "null",
            vary: "Origin",
          }),
      });
      res.end(method === "HEAD" ? undefined : result.bytes);
    } catch {
      if (!res.headersSent) refused();
      else res.destroy();
    }
  };

  private live(principal: WebSessionPrincipal): boolean {
    return !principal.signal.aborted && principal.expiresAt > this.now();
  }

  private resolve(principal: WebSessionPrincipal, pathname: string): ResolvedAsset {
    const asset = resolvePreviewPath(this.options.root, pathname);
    if (
      !asset.ok ||
      !this.options.allowPath(principal, asset.requested) ||
      (asset.rel !== asset.requested && !this.options.allowPath(principal, asset.rel))
    )
      throw unavailable();
    const mime = mimeFor(asset.abs);
    if (mime !== mimeFor(asset.requested)) throw unavailable();
    return { requested: asset.requested, rel: asset.rel, mime };
  }

  private read(asset: ResolvedAsset, method: "GET" | "HEAD", version?: string) {
    return readAsset(
      this.options.root,
      asset.rel,
      0,
      method === "HEAD" ? 0 : MAX_PREVIEW_FILE_BYTES,
      version,
      MAX_PREVIEW_FILE_BYTES,
    );
  }
}
