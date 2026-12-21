import { describe, expect, it } from "vite-plus/test";

import { buildFixFindingsPrompt } from "./diffReview.logic";
import { defaultSelection } from "./diffReviewStore";

const finding = {
  id: "f1",
  file: "src/a.ts",
  line: 12 as number | null,
  title: "Off by one\nin the loop",
  detail: "The last item is skipped.",
  kind: "bug" as const,
};

describe("diff review", () => {
  it("writes each finding on one numbered line with its place", () => {
    const prompt = buildFixFindingsPrompt([
      finding,
      { ...finding, id: "f2", line: null, kind: "tests", title: "No test" },
    ]);
    expect(prompt).toContain("these 2 findings");
    expect(prompt).toContain("1. [bug] `src/a.ts:12`: Off by one in the loop");
    expect(prompt).toContain("2. [tests] `src/a.ts`: No test");
  });

  it("leaves nits unticked", () => {
    expect(defaultSelection([finding, { ...finding, id: "f2", kind: "nit" }])).toEqual(["f1"]);
  });
});
