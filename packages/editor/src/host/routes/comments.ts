// hostFetch 的 comments 路由（S4）：把 OK 的 `/api/comments`、`/api/comment` 动作集适配到 Huhu 的 `comments.*` 能力。
// 本包不依赖业务模块：能力经 CommentsPort 由宿主（plugins/notes 的 commentAdapter）注入。
// 字段对照与差异登记见 .agents/skills-hub/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/verification/comment-field-map.md。
import type { HostRoutes } from "../host-fetch";

/** Huhu `CommentDto` 的结构化副本（只含适配用到的字段；不 import 业务类型）。 */
export interface HuhuComment {
  id: string;
  documentPath: string;
  target: "body" | "property";
  property: string | null;
  anchor: { exact: string; prefix: string; suffix: string; start: number; end: number } | null;
  state: "anchored" | "orphaned";
  version: string;
  createdAt: string;
  updatedAt: string;
  author: string;
  text: string;
}

/** 选区：富文本里是“引用文字 + 上下文”（不使用 PM 坐标）；源码偏移只给重新选择位置的旧入口 / 源码模式 */
export interface PassageInput {
  quote?: string;
  prefix?: string;
  suffix?: string;
  start?: number;
  end?: number;
  expectedSourceVersion?: string;
}

export interface CommentsPort {
  list(path?: string): Promise<HuhuComment[]>;
  create(
    input: PassageInput & { path: string; target: "body" | "property"; property?: string; text: string },
  ): Promise<HuhuComment>;
  update(id: string, text: string, expectedVersion: string): Promise<HuhuComment>;
  relocate(id: string, range: PassageInput): Promise<HuhuComment>;
  delete(id: string): Promise<void>;
}

export interface CommentSelectionRevision {
  vaultId: string;
  path: string;
  epoch: number;
  revision: number;
}

export interface CommentRouteDeps {
  port: CommentsPort;
  /** OK 的 docName（不带扩展名）→ Huhu 笔记路径 */
  pathOf(docName: string): string;
  /** Huhu 路径 → docName */
  docNameOf(path: string): string;
  /** 创建 / 重新定位之前把该文档的编辑落盘：引擎在已保存文本上解析引用文字（D05） */
  flush(docName: string, selectionPath?: string): Promise<void>;
  selectionRevision?(path: string): (CommentSelectionRevision & { sourceVersion: string }) | undefined;
}

/** OK 线程元数据（`CommentThreadMetaSchema`）+ Huhu 扩展字段（P-S4-01：messages / resolved 状态在 state 里） */
export interface OkThreadMeta {
  threadId: string;
  docName: string;
  target: { kind: "body" } | { kind: "property"; key: string; path: (string | number)[] };
  anchor: { exact: string; prefix: string; suffix: string; start: number; end: number } | null;
  state: "anchored" | "orphaned";
  queued: false;
  latestComment: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  version: string;
}

const ms = (iso: string): number => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
};

export function toThreadMeta(c: HuhuComment, docNameOf: (path: string) => string): OkThreadMeta {
  return {
    threadId: c.id,
    docName: docNameOf(c.documentPath),
    target: c.target === "property" && c.property ? { kind: "property", key: c.property, path: [] } : { kind: "body" },
    anchor: c.anchor,
    state: c.state,
    queued: false,
    latestComment: c.text,
    createdBy: c.author,
    createdAt: ms(c.createdAt),
    updatedAt: ms(c.updatedAt),
    version: c.version,
  };
}

interface CreateBody extends PassageInput {
  docName: string;
  propertyKey?: string;
  propertyPath?: (string | number)[];
  body: string;
  selection?: CommentSelectionRevision;
}

interface MutateBody {
  action: string;
  id: string;
  body?: string;
  expectedVersion?: string;
  quote?: string;
  prefix?: string;
  suffix?: string;
  selection?: CommentSelectionRevision;
}

const notAvailable = (what: string): never => {
  throw new Error(`NOT_AVAILABLE: ${what} 在 Huhu 里不可用`);
};

/** AI 派发 / 队列类动作（queue / unqueue / dispatch-*）不接：登记于 comment-field-map.md。 */
const UNSUPPORTED = new Set([
  "queue",
  "unqueue",
  "dispatch-prepare-batch",
  "dispatch-complete-batch",
  "dispatch-prepare",
  "dispatch-complete",
]);

export function commentRoutes(deps: CommentRouteDeps): HostRoutes {
  const paths = new Map<string, string>();
  const meta = (c: HuhuComment) => {
    paths.set(c.id, c.documentPath);
    return toThreadMeta(c, deps.docNameOf);
  };
  const flushSelection = async (docName: string, selection: CommentSelectionRevision): Promise<string> => {
    const verify = () => {
      const live = deps.selectionRevision?.(selection.path);
      if (
        !live ||
        live.vaultId !== selection.vaultId ||
        live.path !== selection.path ||
        live.epoch !== selection.epoch ||
        live.revision !== selection.revision ||
        deps.docNameOf(live.path) !== docName
      ) {
        throw new Error("文档或选区自发起批注后已改变，请重新选择");
      }
      return live.sourceVersion;
    };
    verify();
    await deps.flush(docName, selection.path);
    return verify();
  };
  return {
    "GET /api/comments": async ({ url }) => {
      const doc = url.searchParams.get("doc");
      const path = doc ? deps.pathOf(doc) : undefined;
      const list = await deps.port.list(path);
      for (const [id, known] of paths) if (!path || known === path) paths.delete(id);
      return { threads: list.filter((c) => !path || c.documentPath === path).map(meta) };
    },
    "POST /api/comments": async ({ body }) => {
      const b = body as CreateBody;
      if (!b.propertyKey && !b.quote?.trim() && (b.start === undefined || b.end === undefined))
        throw new Error("正文批注需要选区");
      const path = b.selection?.path ?? deps.pathOf(b.docName);
      const sourceVersion = b.selection ? await flushSelection(b.docName, b.selection) : undefined;
      if (!b.selection) await deps.flush(b.docName);
      const propertyKey = b.propertyKey;
      const created = await deps.port.create({
        path,
        target: propertyKey ? "property" : "body",
        ...(propertyKey ? { property: propertyKey } : {}),
        ...(b.quote !== undefined ? { quote: b.quote } : {}),
        ...(b.prefix !== undefined ? { prefix: b.prefix } : {}),
        ...(b.suffix !== undefined ? { suffix: b.suffix } : {}),
        ...(b.start !== undefined ? { start: b.start } : {}),
        ...(b.end !== undefined ? { end: b.end } : {}),
        ...(sourceVersion !== undefined ? { expectedSourceVersion: sourceVersion } : {}),
        text: b.body,
      });
      return meta(created);
    },
    "POST /api/comment": async ({ body }) => {
      const b = body as MutateBody;
      if (UNSUPPORTED.has(b.action)) return notAvailable(b.action);
      switch (b.action) {
        case "edit":
          if (!b.expectedVersion) throw new Error("缺少批注版本，请重新打开批注");
          return meta(await deps.port.update(b.id, b.body ?? "", b.expectedVersion));
        case "replace": {
          // 重新选择位置：先把编辑落盘，再按引用文字在已保存文本里解析
          const path = b.selection?.path ?? paths.get(b.id);
          if (!path) throw new Error("缺少批注文档，请重新选择");
          const current = (await deps.port.list(path)).find((c) => c.id === b.id && c.documentPath === path);
          if (!current) throw new Error("未找到当前文档的批注，请重新选择");
          const sourceVersion = b.selection
            ? await flushSelection(deps.docNameOf(current.documentPath), b.selection)
            : undefined;
          if (!b.selection) await deps.flush(deps.docNameOf(current.documentPath));
          return meta(
            await deps.port.relocate(b.id, {
              ...(b.quote !== undefined ? { quote: b.quote } : {}),
              ...(b.prefix !== undefined ? { prefix: b.prefix } : {}),
              ...(b.suffix !== undefined ? { suffix: b.suffix } : {}),
              ...(sourceVersion !== undefined ? { expectedSourceVersion: sourceVersion } : {}),
            }),
          );
        }
        default:
          return notAvailable(b.action);
      }
    },
    "DELETE /api/comment": async ({ url }) => {
      const id = url.searchParams.get("id") ?? "";
      await deps.port.delete(id);
      paths.delete(id);
      return { threadId: id };
    },
  };
}
