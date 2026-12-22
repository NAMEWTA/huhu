import type { MessageEnvelopeObject } from "imapflow";
import { z } from "zod";
import { draftRecipient } from "./draft-content.js";
import { addresses, mailboxes, rootHeaders } from "./prepare-reply.js";
import { rfcMessageId } from "../shared/reply-context.js";

export const publicMail = z.strictObject({ participants: z.array(draftRecipient), senderNames: z.array(z.string().min(1).max(200)).max(10).optional(), internetId: rfcMessageId.optional(), date: z.iso.datetime().optional() });

export function publicMailEnvelope(envelope: MessageEnvelopeObject = {}) {
  const from = envelope.from ?? [];
  const participants = [
    ...new Set(
      [...from, ...(envelope.to ?? []), ...(envelope.cc ?? [])].flatMap(({ address }) => {
        const result = draftRecipient.safeParse(address);
        return result.success ? [result.data] : [];
      }),
    ),
  ];
  const senderNames = from.flatMap(({ name }) => (name?.trim() ? [name.trim().slice(0, 200)] : [])).slice(0, 10);
  const id = rfcMessageId.safeParse(envelope.messageId);
  const time = envelope.date && new Date(envelope.date);
  const date = time && Number.isFinite(time.getTime()) ? z.iso.datetime().safeParse(time.toISOString()) : undefined;
  return { participants, senderNames, ...(id.success && { internetId: id.data }), ...(date?.success && { date: date.data }) };
}

export async function readPublicMail(source: Buffer) {
  return publicMailHeaders(await rootHeaders(source));
}

export async function cachedPublicMail(entry: { publicMail?: z.infer<typeof publicMail> | undefined; source: string }, includeSenderNames = false) {
  const cached = entry.publicMail;
  if (cached && (!includeSenderNames || cached.senderNames)) return cached;
  return (await readPublicMail(Buffer.from(entry.source, "base64")).catch(() => undefined)) ?? cached;
}

export function publicMailHeaders(headers: Awaited<ReturnType<typeof rootHeaders>>) {
  const from = mailboxes(headers, "From");
  const participants = [...new Set([...from.map(({ address }) => address), ...addresses(headers, "To"), ...addresses(headers, "Cc")])];
  const senderNames = [...new Set(from.flatMap(({ name }) => (name ? [name.slice(0, 200)] : [])))].slice(0, 10);
  const [field, ...duplicates] = headers.get("Message-ID");
  const id = field && !duplicates.length ? rfcMessageId.safeParse(field.slice(field.indexOf(":") + 1).trim()) : undefined;
  const date = Date.parse(headers.getFirst("Date"));
  const timestamp = Number.isFinite(date) ? z.iso.datetime().safeParse(new Date(date).toISOString()) : undefined;
  return { participants, senderNames, ...(id && id.success && { internetId: id.data }), ...(timestamp?.success && { date: timestamp.data }) };
}
