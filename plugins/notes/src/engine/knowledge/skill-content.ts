import { parseFrontmatter, patchFrontmatter } from "@huhu/vault";
import { safeKnowledgeText } from "./memory.js";

export const skillByteLimit = 24_000;
const sections = [
  ["适用场景", "when to use"],
  ["环境与前提", "prerequisites"],
  ["步骤", "steps"],
  ["禁用条件", "when not to use"],
  ["验证与成功判据", "verification"],
  ["失败案例", "failure cases"],
] as const;

export function skillDiagnostics(content: string, id: string) {
  const result: ("format" | "section" | "sensitive-data")[] = [];
  const fm = parseFrontmatter(content);
  const { name, description, license, compatibility, metadata } = fm.data;
  const validMetadata =
    metadata === undefined ||
    (metadata !== null &&
      typeof metadata === "object" &&
      !Array.isArray(metadata) &&
      Object.values(metadata).every((value) => typeof value === "string"));
  const allowed = new Set(["name", "description", "license", "compatibility", "metadata"]);
  if (
    Buffer.byteLength(content) > skillByteLimit ||
    fm.errors.length ||
    name !== id ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(id) ||
    id.length > 64 ||
    typeof description !== "string" ||
    !description.trim() ||
    description.length > 1024 ||
    (license !== undefined &&
      (typeof license !== "string" || !license.trim() || license.length > 160 || /[\r\n]/u.test(license))) ||
    (compatibility !== undefined && (typeof compatibility !== "string" || compatibility.length > 500)) ||
    !validMetadata ||
    Object.keys(fm.data).some((key) => !allowed.has(key))
  )
    result.push("format");
  const headings = new Map<string, string>();
  let current: string | undefined;
  let fence: string | undefined;
  for (const line of fm.doc.body.split("\n")) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (fence[0] === marker[0] && marker.length >= fence.length) fence = undefined;
    }
    if (!fence && !marker) {
      const heading = /^#{2,6}\s+(.+?)\s*#*\s*$/u.exec(line)?.[1]?.toLowerCase();
      if (heading) {
        current = heading;
        headings.set(current, "");
        continue;
      }
    }
    if (current && line.trim() && !marker) headings.set(current, (headings.get(current) ?? "") + line.trim());
  }
  if (sections.some(([label, english]) => !headings.get(label) && !headings.get(english))) result.push("section");
  // The document signature stays in the approved bytes. Scan the full YAML and body after it.
  if (!safeKnowledgeText(content.slice(fm.doc.bom.length))) result.push("sensitive-data");
  return { diagnostics: result, ...(typeof license === "string" && { license }) };
}

export function createSkillContent(id: string, title: string, draft: string) {
  const parsed = parseFrontmatter(draft);
  if (parsed.errors.length) return;
  return patchFrontmatter(draft, {
    name: id,
    description: typeof parsed.data.description === "string" ? parsed.data.description : title,
  });
}

function comparable(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
}

export function copiesEvidence(content: string, evidence: readonly string[]) {
  if (/huhu:\/\/knowledge\/|(?:^|\s)\.huhu\//imu.test(content)) return true;
  const text = comparable(content);
  return evidence.some((body) =>
    body.split("\n").some((line) => {
      const quote = comparable(line.replace(/^\s*[-#>]+\s*/u, ""));
      return quote.length >= 8 && text.includes(quote);
    }),
  );
}
