import type { CodeReviewGenerationResult } from "@t3tools/provider-core/server/textGeneration";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { normalizeCodeReviewFindings } from "./codeReviewNormalize.ts";
import { CodeReviewResult } from "@t3tools/contracts/review";

type Generated = CodeReviewGenerationResult["findings"][number];

const finding = (overrides: Partial<Generated> = {}): Generated => ({
  file: "src/a.ts",
  line: 12,
  title: "Divides by zero when the list is empty",
  detail: "average() divides by items.length, which is 0 for an empty cart.",
  kind: "bug",
  ...overrides,
});

const encodeResult = Schema.encodeSync(CodeReviewResult);
const changed = new Set(["src/a.ts", "src/b.ts"]);

describe("normalizeCodeReviewFindings", () => {
  it("keeps only findings in the reviewed diff and numbers what is left", () => {
    const findings = normalizeCodeReviewFindings(
      {
        findings: [
          finding({ file: "src/elsewhere.ts" }),
          finding({ file: "b/src/b.ts", kind: "security" }),
          finding({ file: "../../etc/passwd" }),
          finding({ title: "  \n " }),
          finding({ file: "./src/a.ts", line: 0, kind: "nit" }),
        ],
      },
      changed,
    );
    expect(findings.map(({ id, file, line, kind }) => ({ id, file, line, kind }))).toEqual([
      { id: "f1", file: "src/b.ts", line: 12, kind: "security" },
      { id: "f2", file: "src/a.ts", line: null, kind: "nit" },
    ]);
  });

  it("bounds an oversized reply to what the wire contract accepts", () => {
    const findings = normalizeCodeReviewFindings(
      {
        findings: Array.from({ length: 40 }, () =>
          finding({ title: `one\ntwo ${"t".repeat(400)}`, detail: "😀".repeat(400) }),
        ),
      },
      changed,
    );
    expect(findings).toHaveLength(30);
    expect(findings[0]?.title.startsWith("one two t")).toBe(true);
    expect(findings.at(-1)?.id).toBe("f30");
    // The contract's own limits are the check: a title or detail one char over fails to encode.
    expect(() =>
      encodeResult({
        findings,
        reviewedAt: "2026-01-01T00:00:00.000Z",
        modelSelection: { instanceId: "codex", model: "gpt" } as CodeReviewResult["modelSelection"],
        truncated: false,
      }),
    ).not.toThrow();
    expect(findings[0]?.detail.isWellFormed()).toBe(true);
  });
});
