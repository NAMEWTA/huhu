/**
 * 共享图片过渡：把「入口里的那一张缩略图」原地延展成详情头图，返回时反向还原。
 * 只用同文档 View Transitions：给选中的那一张图临时赋予唯一的 view-transition-name，过渡结束或被打断后立即清除。
 * 缺少 API、图片没有解码、源图已不在文档里、减少动效时一律直接执行 update，不阻塞、不抛错。
 */

export interface SharedImageTransitionOptions {
  /** 入口里被选中的那张 <img>（打开时是缩略图，返回时是详情头图）。 */
  source: HTMLImageElement | null | undefined;
  /**
   * 更新界面，并返回更新后与 source 同一文件的那张 <img>（头图或回到原入口的缩略图）。
   * 无论是否播放过渡，它都恰好执行一次；返回 null 表示这一侧没有可对应的图，源图原地淡出，界面其余部分直接切换（根元素不参与视图过渡）。
   * 视图过渡路径下可以返回 Promise：浏览器等它完成再截取新状态，所以界面框架异步提交也能对上目标图。
   */
  update(): MaybePromise<HTMLImageElement | null | undefined | void>;
  /** 减少动效（系统或工作台偏好）：直接执行 update。 */
  reduced: boolean;
}

export interface SharedImageTransitionHandle {
  /** 是否真的开始了视图过渡（false = 已直接切换）。 */
  readonly played: boolean;
  /** 过渡结束、被跳过或直接切换后完成；永不拒绝。 */
  readonly finished: Promise<void>;
  /** 立刻跳到终态并清理临时名称。 */
  skip(): void;
}

type MaybePromise<T> = T | Promise<T>;
type StartViewTransition = (update: () => void | Promise<void>) => {
  ready: Promise<unknown>;
  finished: Promise<unknown>;
  skipTransition(): void;
};

let active: { skip(): void } | null = null;
let serial = 0;

function clearName(image: HTMLElement | null | undefined) {
  image?.style.removeProperty("view-transition-name");
  image?.style.removeProperty("view-transition-class");
  if (image) delete image.dataset.sharedImage;
}

function tag(image: HTMLElement | null | undefined, name: string) {
  if (!image) return;
  image.style.setProperty("view-transition-name", name);
  // 让样式只作用于共享图片，不波及其他视图过渡。
  image.style.setProperty("view-transition-class", "hu-shared-image");
  image.dataset.sharedImage = "";
}

/** 当前这次视图过渡（如果有）立刻跳到终态。用于播放中偏好变为减少动效，或有新的导航打断。 */
export function skipSharedImageTransition(): void {
  active?.skip();
}

/** 源图已解码、可见、环境有视图过渡、且没有减少动效时才值得播放。 */
export function canRunSharedImageTransition(
  source: HTMLImageElement | null | undefined,
  reduced: boolean,
): source is HTMLImageElement {
  if (reduced || !source || !source.isConnected) return false;
  if (
    typeof document === "undefined" ||
    typeof (document as Document & { startViewTransition?: unknown }).startViewTransition !== "function"
  )
    return false;
  if (!source.complete || source.naturalWidth === 0) return false;
  const box = source.getBoundingClientRect();
  return box.width >= 1 && box.height >= 1;
}

export function runSharedImageTransition({
  source,
  update,
  reduced,
}: SharedImageTransitionOptions): SharedImageTransitionHandle {
  skipSharedImageTransition();
  if (!canRunSharedImageTransition(source, reduced)) {
    void update();
    return { played: false, finished: Promise.resolve(), skip() {} };
  }
  const name = `hu-shared-image-${++serial}`;
  let target: HTMLElement | null | undefined;
  let settled = false;
  tag(source, name);
  const start = (document as Document & { startViewTransition: StartViewTransition }).startViewTransition.bind(
    document,
  );
  let transition: ReturnType<StartViewTransition>;
  try {
    transition = start(async () => {
      clearName(source);
      const next = await update();
      target = next ?? null;
      // 更新是异步提交的：等它回来时这次过渡可能已被跳过或被下一次取代，迟到的目标节点绝不能再被命名。
      if (settled) return;
      tag(target, name);
    });
  } catch {
    // 视图过渡无法开始（例如文档不可见）：直接切换。
    clearName(source);
    void update();
    return { played: false, finished: Promise.resolve(), skip() {} };
  }
  const cleanup = () => {
    if (settled) return;
    settled = true;
    clearName(source);
    clearName(target);
    if (active === handle) active = null;
  };
  // ready 在被跳过或更新回调失败时会拒绝；这里只负责清理，失败本身由 updateCallbackDone 上报。
  void transition.ready.catch(() => undefined);
  const handle: SharedImageTransitionHandle = {
    played: true,
    finished: transition.finished
      .then(
        () => undefined,
        () => undefined,
      )
      .then(cleanup),
    skip() {
      try {
        transition.skipTransition();
      } catch {
        // 已结束
      }
      cleanup();
    },
  };
  active = handle;
  return handle;
}

/**
 * 共享图片过渡的交接：过渡需要「新界面里对应的那张图」，而新界面由框架异步提交（可能是另一个模块或另一个标签里的查看器）。
 * 发起方先 await 登记，新界面提交后用 announceImageArrival 报到；超时则当作没有对应图，源图原地淡出。
 * 双方用同一个 imageArrivalKey 约定「哪个界面里的哪张图」，所以来源和目标不必互相引用。
 */
export type ImageArrivalScene = "detail" | "tile";
export const imageArrivalKey = (scene: ImageArrivalScene, vaultId: string, path: string) =>
  `${scene}:${vaultId}\u0000${path}`;

const ARRIVAL_TIMEOUT_MS = 600;
const waiting = new Map<
  string,
  { resolve(image: HTMLImageElement | null): void; timer: ReturnType<typeof setTimeout> }
>();

export function awaitImageArrival(key: string, timeoutMs = ARRIVAL_TIMEOUT_MS): Promise<HTMLImageElement | null> {
  waiting.get(key)?.resolve(null);
  return new Promise((resolve) => {
    const finish = (image: HTMLImageElement | null) => {
      const entry = waiting.get(key);
      if (entry?.resolve === finish) {
        clearTimeout(entry.timer);
        waiting.delete(key);
      }
      resolve(image);
    };
    waiting.set(key, { resolve: finish, timer: setTimeout(() => finish(null), timeoutMs) });
  });
}

/** 有发起方正在等这张图报到。新界面还在读图时用它先交出焦点，等图到了再报到。 */
export const isImageArrivalPending = (key: string): boolean => waiting.has(key);

/** 新界面提交后报到。返回 true 表示有人在等（即这次是用户从入口点进来的，调用方应当移交焦点）。 */
export function announceImageArrival(key: string, image: HTMLImageElement | null): boolean {
  const entry = waiting.get(key);
  if (!entry) return false;
  entry.resolve(image);
  return true;
}
