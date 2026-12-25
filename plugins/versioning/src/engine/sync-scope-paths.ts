import { z } from "zod";

export const portableDeclaration = z.strictObject({
  format: z.literal(1),
  sources: z
    .array(
      z.strictObject({
        namespace: z
          .string()
          .max(32)
          .regex(/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/u),
        transport: z.enum(["stdio", "streamable-http", "sse"]),
      }),
    )
    .max(32),
});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
type LedgerKind = "ledger-records" | "ledger-attachments";
export function ledgerKind(file: string): LedgerKind | null {
  if (file === ".huhu/ledger/books.json") return "ledger-records";
  const parts = file.split("/");
  if (parts[0] !== ".huhu" || parts[1] !== "ledger" || parts[2] !== "books" || !uuid.test(parts[3] ?? "")) return null;
  if (parts.length === 5 && parts[4] === "state.json") return "ledger-records";
  if (parts.length === 6 && parts[4] === "attachments" && uuid.test(parts[5] ?? "")) return "ledger-attachments";
  return null;
}
