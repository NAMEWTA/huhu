import { modelEndpoint, postModelJson } from "@huhu/kernel";
import { z } from "zod";

export type AiMessage = { role: "system" | "user"; content: string };
export type AiResult =
  | { ok: true; text: string }
  | { ok: false; reason: "cancelled" | "timeout" | "auth" | "redirect" | "response" | "network" };

export function aiEndpoint(input: string): string | undefined {
  return modelEndpoint(input);
}

const responseSchema = z.object({
  choices: z
    .tuple([z.object({ message: z.object({ content: z.string().trim().min(1).max(32_000) }) })])
    .rest(z.unknown()),
});

export async function mailCompletion(
  endpoint: string,
  model: string,
  key: string | undefined,
  messages: AiMessage[],
  signal: AbortSignal,
): Promise<AiResult> {
  const result = await postModelJson({
    endpoint,
    key,
    signal,
    body: { model, messages, stream: false },
    timeoutMs: 10_000,
    maxResponseBytes: 256 * 1024,
  });
  if (!result.ok) return { ok: false, reason: result.reason === "size" ? "response" : result.reason };
  const parsed = responseSchema.safeParse(result.value);
  if (!parsed.success) return { ok: false, reason: "response" };
  const text = parsed.data.choices[0].message.content;
  return { ok: true, text: key ? text.replaceAll(key, "[已隐藏]") : text };
}
