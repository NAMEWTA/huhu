import { once } from "node:events";
import { createServer } from "node:http";

export type WikiModelRequest = {
  stage: string;
  material?: Array<{ ref: string; text: string }>;
  text?: string;
  fragment?: string;
  sourceId?: string;
  keys?: string[];
  facts?: Array<{ id: string }>;
  pending?: Array<{ id: string }>;
};

export async function wikiModel(reply?: (request: WikiModelRequest) => Promise<unknown> | unknown) {
  const calls: WikiModelRequest[] = [];
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        if (!Buffer.isBuffer(chunk)) throw new Error("合成 HTTP 请求流必须是字节");
        chunks.push(chunk);
      }
      const text = Buffer.concat(chunks).toString("utf8");
      const envelope = JSON.parse(text);
      const request = JSON.parse(envelope.messages.at(-1).content) as WikiModelRequest;
      calls.push(request);
      const value = (await reply?.(request)) ?? wikiReply(request);
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          usage: { prompt_tokens: 15, completion_tokens: 18, total_tokens: 33 },
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }],
        }),
      );
    } catch {
      res.writeHead(400).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("测试模型端点无法启动");
  return {
    calls,
    endpoint: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}

export function wikiReply(request: WikiModelRequest) {
  if (request.stage === "organizer") return { order: request.keys };
  if (request.stage === "analyzer")
    return { findings: request.facts?.map(({ id }) => ({ factId: id, state: "verified", reason: "测试原句存在" })) };
  if (request.stage === "resolver")
    return { questions: request.pending?.map(({ id }) => ({ id, state: "still-open", factIds: [] })) };
  const facts = (request.text ?? "")
    .split("\n")
    .filter((line) => /^铜湾|^南港|^星桥/.test(line))
    .map((statement) => {
      const key = statement.slice(0, 2);
      return {
        key,
        title: key,
        category: "entity",
        predicate: "测试观察",
        statement,
        quote: statement,
        fragment: request.fragment,
        validFrom: null,
        validTo: null,
        qualifier: null,
        relation: statement.includes("已经关闭") ? "contradicts" : "supports",
      };
    });
  return { facts, questions: request.text?.includes("待核") ? [{ key: "铜湾", question: "是否有具体日期？" }] : [] };
}
