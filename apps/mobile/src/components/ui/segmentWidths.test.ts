import { describe, expect, it } from "vite-plus/test";

import { computeSegmentWidths, longestWord } from "./segmentWidths";

const sum = (widths: ReadonlyArray<number>) => widths.reduce((total, width) => total + width, 0);

describe("computeSegmentWidths", () => {
  it("splits evenly when every label fits an equal share", () => {
    expect(computeSegmentWidths(300, 3, [60, 80, 70])).toEqual([100, 100, 100]);
  });

  it("lets long labels borrow slack when all labels fit on one line", () => {
    const widths = computeSegmentWidths(300, 3, [60, 140, 70]);
    expect(widths).toEqual([70, 150, 80]);
  });

  // The scheduled task picker on a phone: At a time, Once, Interval, On webhook, On event.
  it("keeps one-word labels whole when the labels need more than one line", () => {
    const natural = [78, 54, 69, 103, 79];
    const words = [48, 54, 69, 80, 55];
    const widths = computeSegmentWidths(342, 5, natural, words);
    expect(widths[1]).toBe(54);
    expect(widths[2]).toBe(69);
    widths.forEach((width, index) => expect(width).toBeGreaterThanOrEqual(words[index]!));
    expect(sum(widths)).toBeCloseTo(342);
  });

  it("scales proportionally when even the longest words do not fit", () => {
    const widths = computeSegmentWidths(100, 2, [80, 120], [70, 90]);
    expect(widths).toEqual([40, 60]);
  });

  it("scales proportionally before the words are measured", () => {
    const widths = computeSegmentWidths(342, 5, [78, 54, 69, 103, 79]);
    expect(widths[1]).toBeLessThan(54);
    expect(sum(widths)).toBeCloseTo(342);
  });
});

describe("longestWord", () => {
  it("picks the longest space-separated word", () => {
    expect(longestWord("On webhook")).toBe("webhook");
    expect(longestWord("At a time")).toBe("time");
    expect(longestWord("Once")).toBe("Once");
  });
});
