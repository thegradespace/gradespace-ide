import type { CodeReviewFinding } from "@t3tools/contracts/review";

function oneLine(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

/** Findings are model output about the user's own diff; the agent still verifies each one. */
export function buildFixFindingsPrompt(findings: ReadonlyArray<CodeReviewFinding>): string {
  return [
    findings.length === 1
      ? "A separate reviewer read the current changes and raised this finding. Fix it."
      : `A separate reviewer read the current changes and raised these ${findings.length} findings. Fix them.`,
    "Check each one against the code first. If a finding is wrong, say why and leave that code alone. Keep the change focused and run the checks that cover what you touch.",
    "<findings>",
    ...findings.map((finding, index) => {
      const where = finding.line === null ? finding.file : `${finding.file}:${finding.line}`;
      return `${index + 1}. [${finding.kind}] \`${oneLine(where)}\`: ${oneLine(finding.title)}\n   ${oneLine(finding.detail)}`;
    }),
    "</findings>",
  ].join("\n");
}
