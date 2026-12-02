import type { EngineClient } from "@huhu/workbench";
import { expect, test } from "vitest";
import { onOpenCaptureRequest, requestOpenCapture, type OpenCaptureRequest } from "../src/ui/open-capture.js";

test("收件定位在首次挂载和模块已打开时送给原 Engine 客户端", () => {
  const engine = {} as EngineClient;
  const replacement = {} as EngineClient;
  const delivered: string[] = [];
  const other: string[] = [];
  requestOpenCapture(engine, "first");
  const offOther = onOpenCaptureRequest(replacement, ({ id }) => other.push(id));
  try {
    const off = onOpenCaptureRequest(engine, ({ id }) => delivered.push(id));
    requestOpenCapture(engine, "second");
    off();
    expect(delivered).toEqual(["first", "second"]);
    expect(other).toEqual([]);
  } finally {
    offOther();
  }
});

test("从图片详情返回时，定位请求带着那张图的路径，没有图时不带这个字段", () => {
  const engine = {} as EngineClient;
  const delivered: OpenCaptureRequest[] = [];
  requestOpenCapture(engine, "early", "附件/a.png");
  const off = onOpenCaptureRequest(engine, (request) => delivered.push(request));
  requestOpenCapture(engine, "plain");
  off();
  expect(delivered).toEqual([{ id: "early", image: "附件/a.png" }, { id: "plain" }]);
  expect("image" in delivered[1]!).toBe(false);
});
