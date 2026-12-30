// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { withViewStyles } from "@huhu/ui/view-styles";
import { createViewOwner } from "../src/rich/view-owner.js";
import { styledViews } from "../src/rich/styled-views.js";

test("视频和 PDF 同时等待时只请求一份样式，修复样式不替另一个失败的视图重试", async () => {
  const pending = Promise.withResolvers<void>();
  const started = Promise.withResolvers<HTMLLinkElement>();
  const load = vi.fn().mockImplementationOnce(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/assets/ok-media.css";
    document.head.append(link);
    started.resolve(link);
    return pending.promise;
  }).mockResolvedValue(undefined);
  const shared = withViewStyles(load, "media");
  const view = styledViews(shared,"media");
  const video = createViewOwner(view(async () => "video"));
  const pdf = createViewOwner(view(async () => "pdf"));
  const sheet = () => document.head.querySelector<HTMLLinkElement>('link[href$="/ok-media.css"]');
  try {
    const first = Promise.allSettled([video.request(), pdf.request()]);
    const broken = await started.promise;
    expect(load).toHaveBeenCalledTimes(1);
    expect(shared.settled()).toBe(false);
    broken.dispatchEvent(new Event("error"));
    pending.reject(new Error("blocked"));
    expect((await first).map(result => result.status)).toEqual(["rejected","rejected"]);
    expect(video.get().state).toBe("failed");
    expect(pdf.get().state).toBe("failed");

    const retry = video.request();
    await vi.waitFor(() => expect(sheet()).not.toBe(broken));
    const repaired = sheet()!;
    expect(video.get().state).toBe("loading");
    Object.defineProperty(repaired,"sheet",{value:{disabled:false}});
    repaired.dispatchEvent(new Event("load"));
    expect(await retry).toBe("video");
    expect(shared.settled()).toBe(true);
    pdf.begin();
    expect(pdf.get().state).toBe("failed");
    expect(await pdf.request()).toBe("pdf");
    expect(sheet()).toBe(repaired);
    expect(document.head.querySelectorAll('link[href$="/ok-media.css"]')).toHaveLength(1);
  } finally {
    sheet()?.remove();
  }
});
