import type { CodeReviewGenerationResult } from "@t3tools/provider-core/server/textGeneration";
import { splitsSurrogatePair } from "@t3tools/shared/assistantCitations";
import {
  CODE_REVIEW_DETAIL_MAX_CHARS,
  CODE_REVIEW_MAX_FINDINGS,
  CODE_REVIEW_TITLE_MAX_CHARS,
  type CodeReviewFinding,
} from "@t3tools/contracts/review";

function clamp(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const end = splitsSurrogatePair(text, maxChars - 1) ? maxChars - 2 : maxChars - 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

// Models sometimes echo the diff header's prefix or a leading "./".
function changedPath(raw: string, changedFiles: ReadonlySet<string>): string | null {
  const path = raw.trim();
  const candidates = [path, path.replace(/^\.\//, ""), path.replace(/^[ab]\//, "")];
  return candidates.find((candidate) => changedFiles.has(candidate)) ?? null;
}

/** Bounds a reviewer's reply to the wire contract and drops findings outside the reviewed diff. */
export function normalizeCodeReviewFindings(
  generated: CodeReviewGenerationResult,
  changedFiles: ReadonlySet<string>,
): CodeReviewFinding[] {
  const kept: Omit<CodeReviewFinding, "id">[] = [];
  for (const finding of generated.findings) {
    if (kept.length === CODE_REVIEW_MAX_FINDINGS) break;
    const file = changedPath(finding.file, changedFiles);
    const title = finding.title.replace(/\s+/g, " ").trim();
    const detail = finding.detail.trim();
    if (file === null || title.length === 0 || detail.length === 0) continue;
    kept.push({
      file,
      line: finding.line !== null && finding.line >= 1 ? finding.line : null,
      title: clamp(title, CODE_REVIEW_TITLE_MAX_CHARS),
      detail: clamp(detail, CODE_REVIEW_DETAIL_MAX_CHARS),
      kind: finding.kind,
    });
  }
  return kept.map((finding, index) => ({ id: `f${index + 1}`, ...finding }));
}
