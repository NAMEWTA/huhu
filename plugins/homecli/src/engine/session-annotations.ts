import { HuhuError, errors, newId } from "@huhu/contracts";
import { HerdrError, type HerdrClient } from "@huhu/herdr-client";
import { launchHash } from "./launch-binding.js";
import {
  sessionGeneration,
  type ProgramStatus,
  type ReviewComment,
  type SessionRecord,
  type SessionsDeps,
  type WaitingInfo,
} from "./session-record.js";
import type { SessionStore } from "./session-store.js";

const MAX_COMMENTS = 200;
const hasControl = (s: string): boolean => {
  for (const ch of s) {
    const n = ch.codePointAt(0) as number;
    if (n < 0x20 || (n >= 0x7f && n <= 0x9f)) return true;
  }
  return false;
};
/** 写进终端的路径：只保留字母数字（含中文等）和 . _ - / @ + ~ 空格，其余一律换成 _（文件名里的 ; $ ` | 等不能被 shell 解释）。 */
const safePath = (p: string): string => Array.from(p, (ch) => (/[\p{L}\p{N}._\-/@+~ ]/u.test(ch) ? ch : "_")).join("");
/** C0、DEL 与 C1 控制字符（如 U+009B）都不进终端：替换成空格并压缩空白。 */
const noControl = (s: string): string =>
  Array.from(s, (ch) => {
    const c = ch.codePointAt(0) as number;
    return c < 0x20 || (c >= 0x7f && c <= 0x9f) ? " " : ch;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim();

/** Persisted waiting/review annotations, with the one existing review-send lock. */
export class SessionAnnotations {
  constructor(
    private readonly d: SessionsDeps,
    private readonly store: SessionStore,
    private readonly terminalClient: (session: SessionRecord) => Promise<HerdrClient>,
  ) {}

  // ---- 等人工（Herdr 状态订阅）----
  /** 终端对应的运行中会话（核对 huhu.session 标签由调用方负责）。 */
  byTerminal(terminalId: string, sessionLabel?: string): SessionRecord | null {
    return (
      this.store
        .list()
        .find(
          (x) => x.terminalId === terminalId && x.state === "running" && (!sessionLabel || x.id === sessionLabel),
        ) ?? null
    );
  }

  /** 应用一条程序状态：返回是否发生了“进入 blocked”或“离开 blocked”。同一次 blocked 重复到达（重连、快照）不产生新的发生标识。 */
  applyStatus(
    sessionId: string,
    status: ProgramStatus | null,
  ): { session: SessionRecord; transition: "blocked" | "cleared" | null } {
    const sess = this.store.get(sessionId);
    const w = sess.waiting;
    if (status?.state === "blocked") {
      if (w?.active) {
        const next = { ...w, kind: status.kind ?? null, msg: status.msg ?? null, app: status.app ?? w.app };
        if (JSON.stringify(next) !== JSON.stringify(w)) this.store.save({ ...sess, waiting: next });
        return { session: this.store.get(sessionId), transition: null };
      }
      this.store.save({
        ...sess,
        waiting: {
          n: (w?.n ?? 0) + 1,
          active: true,
          kind: status.kind ?? null,
          msg: status.msg ?? null,
          app: status.app ?? null,
          since: this.d.now().toISOString(),
          ...(w?.taskId ? { taskId: w.taskId } : {}),
          ...(w?.handled !== undefined ? { handled: w.handled } : {}),
        },
      });
      return { session: this.store.get(sessionId), transition: "blocked" };
    }
    if (w?.active) {
      this.store.save({ ...sess, waiting: { ...w, active: false } });
      return { session: this.store.get(sessionId), transition: "cleared" };
    }
    return { session: sess, transition: null };
  }

  /** 终端结束：未解除的等待标为过期。 */
  expireWaiting(sessionId: string): boolean {
    const sess = this.store.get(sessionId);
    if (!sess.waiting?.active) return false;
    this.store.save({ ...sess, waiting: { ...sess.waiting, active: false, expired: true } });
    return true;
  }

  markWaitingHandled(sessionId: string, n: number): void {
    const sess = this.store.get(sessionId);
    if (sess.waiting?.n === n && sess.waiting.handled !== n)
      this.store.save({ ...sess, waiting: { ...sess.waiting, handled: n } });
  }

  setWaitingTask(sessionId: string, taskId: string): void {
    const sess = this.store.get(sessionId);
    if (sess.waiting && sess.waiting.taskId !== taskId)
      this.store.save({ ...sess, waiting: { ...sess.waiting, taskId } });
  }

  setWaitingTaskRun(sessionId: string, occurrence: number, taskRun: NonNullable<WaitingInfo["taskRun"]>): boolean {
    const session = this.store.get(sessionId);
    const waiting = session.waiting;
    if (!waiting?.active || waiting.n !== occurrence) return false;
    if (waiting.taskRun?.taskId === taskRun.taskId && waiting.taskRun.runId === taskRun.runId) return false;
    this.store.save({ ...session, waiting: { ...waiting, taskRun } });
    return true;
  }

  pinWaitingOwner(sessionId: string, occurrence: number, dispatchId: string): boolean {
    const session = this.store.get(sessionId);
    const waiting = session.waiting;
    if (!waiting?.active || waiting.n !== occurrence) return false;
    if (waiting.ownerDispatchId) return waiting.ownerDispatchId === dispatchId;
    this.store.save({ ...session, waiting: { ...waiting, ownerDispatchId: dispatchId } });
    return true;
  }

  // ---- 变更审查意见 ----

  comments(id: string): ReviewComment[] {
    return this.store.get(id).reviewComments ?? [];
  }

  addComment(id: string, c: { path: string; side: "old" | "new"; line: number; text: string }): ReviewComment {
    const s = this.store.get(id);
    const text = noControl(c.text);
    if (!text) throw errors.invalidInput("意见不能为空");
    if (text.length > 2000) throw errors.invalidInput("意见最多 2000 个字");
    if (
      !c.path ||
      hasControl(c.path) ||
      c.path.startsWith("/") ||
      c.path.split("/").includes("..") ||
      c.path.length > 1000
    )
      throw errors.invalidInput("文件路径无效");
    if (!Number.isInteger(c.line) || c.line < 1 || c.line > 10_000_000) throw errors.invalidInput("行号无效");
    const list = s.reviewComments ?? [];
    if (list.length >= MAX_COMMENTS) throw errors.invalidInput(`每个会话最多 ${MAX_COMMENTS} 条意见，请先删除已发送的`);
    const comment: ReviewComment = {
      id: newId("cap").replace(/^cap-/, "rc-"),
      path: c.path,
      side: c.side,
      line: c.line,
      text,
      createdAt: this.d.now().toISOString(),
      sentAt: null,
    };
    this.store.save({ ...s, reviewComments: [...list, comment] });
    return comment;
  }

  deleteComment(id: string, commentId: string): void {
    const s = this.store.get(id);
    const list = s.reviewComments ?? [];
    const comment = list.find((x) => x.id === commentId);
    if (!comment) throw errors.notFound("意见不存在");
    this.store.save({ ...s, reviewComments: list.filter((x) => x.id !== commentId) });
    if (comment.sending) this.d.inputOwnership?.notifyReviewRecovered(id);
  }

  private sending = new Set<string>();

  /** 把意见整理成一段文本写入会话输入（terminal.send，会自动回车提交）；dryRun 只返回将要发送的文本。成功后才标记已发送。 */
  async sendComments(
    id: string,
    ids?: string[],
    dryRun = false,
    generation?: string,
    controlId?: string,
  ): Promise<{ sent: number; text: string }> {
    const s = this.store.get(id);
    if (!dryRun && s.controlled) throw errors.invalidInput("受控 Codex 会话只支持任务原生输入");
    if (!dryRun && (s.state !== "running" || !s.terminalId))
      throw errors.invalidInput("会话没有在运行：恢复会话后再发送");
    if (this.sending.has(id)) throw errors.invalidInput("正在发送上一批意见，请稍候");
    const all = s.reviewComments ?? [];
    // 显式指定时也只允许“未发送”的（含发送状态未知的）；已确认发送过的不能再发
    const chosen = ids
      ? all.filter((c) => ids.includes(c.id) && c.sentAt === null && (generation === undefined || !c.sending))
      : all.filter((c) => c.sentAt === null && !c.sending);
    if (generation !== undefined && ids && chosen.length !== new Set(ids).size)
      throw errors.invalidInput("审查意见已发送、状态待核实或不属于这个会话");
    if (chosen.length === 0) throw errors.invalidInput("没有待发送的意见");
    const text = [
      "请根据以下审查意见继续工作：",
      ...chosen.map((c) => `${safePath(c.path)}:${c.side === "new" ? "新" : "旧"}${c.line} — ${c.text}`),
    ].join("\n");
    if (dryRun) return { sent: 0, text };
    const release = this.d.inputOwnership?.take(id, "review", controlId, {
      recovering: chosen.every((comment) => comment.sending),
    });
    if (this.d.inputOwnership && !release) throw errors.invalidInput("该会话的输入权当前已被占用");
    this.sending.add(id);
    try {
      const client = await this.terminalClient(s);
      if (generation !== undefined) {
        const latest = this.store.get(id);
        if (sessionGeneration(latest) !== generation || launchHash(latest.reviewComments ?? []) !== launchHash(all))
          throw errors.versionConflict(launchHash(latest));
      }
      const mark = (patch: (c: ReviewComment) => ReviewComment) => {
        const cur = this.store.get(id);
        this.store.save({
          ...cur,
          reviewComments: (cur.reviewComments ?? []).map((c) => (chosen.some((x) => x.id === c.id) ? patch(c) : c)),
        });
      };
      const clear = (c: ReviewComment): ReviewComment => {
        const { sending: _s, ...rest } = c;
        return rest;
      };
      // 先落盘“发送中”：发送期间崩溃时，重启后能看出这批意见送达状态未知，而不是静默重发
      mark((c) => ({ ...c, sending: true }));
      try {
        await client.call("terminal.send", { terminal: s.terminalId, text });
      } catch (e) {
        if (e instanceof HerdrError) {
          mark(clear); // Core 明确拒绝了：没有送达
          const msg = `${e.message} ${e.kind ?? ""}`;
          if (/not.?found|unknown terminal|no such terminal|no terminal|has finished|finished/i.test(msg))
            throw errors.invalidInput("会话的终端已经结束：恢复会话后再发送");
          throw e;
        }
        // 超时或连接中断：请求可能已经送达。保留“发送中”，由用户确认后再决定是否重发
        throw new HuhuError(
          "INTERNAL",
          "发送结果未知（连接中断或超时）：这批意见标记为“发送状态未知”，确认终端里没有收到后再重发",
          { retryable: false },
        );
      }
      const at = this.d.now().toISOString();
      mark((c) => ({ ...clear(c), sentAt: at }));
      return { sent: chosen.length, text };
    } finally {
      this.sending.delete(id);
      release?.();
    }
  }

  rename(id: string, name: string): SessionRecord {
    if (!name.trim()) throw errors.invalidInput("名称必填");
    const next = { ...this.store.get(id), name: name.trim() };
    this.store.save(next);
    return next;
  }
}
