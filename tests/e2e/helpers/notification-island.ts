import path from "node:path";
import { NotificationStore } from "../../../packages/kernel/src/notifications.js";

/** Populate a fresh, unopened fixture vault using the same records as the prototype. */
export function seedIslandNotices(vault: string) {
  const store = new NotificationStore(path.join(vault, ".huhu", "notifications.ndjson"));
  const old = store.create({ title: "每周回顾已完成", module: "automations", body: "本周的路线和照片已汇总到周记" });
  store.markRead([old.id]);
  store.create({ title: "周六的集合地点", module: "mail", body: "林禾 · 把起点改在旧车站北门吧。" });
  return store.create({ title: "整理沿河路线照片", module: "tasks", body: "今天 16:00 前选出三张封面候选" });
}
