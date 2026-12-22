/** Segment widths for a flat segmented control, from each label's measured widths. */
export function computeSegmentWidths(
  innerWidth: number,
  optionCount: number,
  measuredWidths: ReadonlyArray<number> | null,
  wordWidths: ReadonlyArray<number> | null = null,
): number[] {
  if (optionCount === 0 || innerWidth <= 0) return [];
  const equalWidth = innerWidth / optionCount;
  if (!measuredWidths || measuredWidths.length !== optionCount) {
    return Array.from({ length: optionCount }, () => equalWidth);
  }
  const widest = Math.max(...measuredWidths);
  if (widest <= equalWidth) {
    return Array.from({ length: optionCount }, () => equalWidth);
  }
  const totalNatural = measuredWidths.reduce((sum, width) => sum + width, 0);
  if (totalNatural <= 0) {
    return Array.from({ length: optionCount }, () => equalWidth);
  }
  if (totalNatural <= innerWidth) {
    const slack = (innerWidth - totalNatural) / optionCount;
    return measuredWidths.map((width) => width + slack);
  }
  // Too long for one line: keep each label's longest word whole, then share what is left
  // among labels that can wrap at a space, so "Once" never breaks into "Onc / e".
  if (wordWidths && wordWidths.length === optionCount) {
    const minimums = wordWidths.map((word, index) => Math.min(word, measuredWidths[index]!));
    const totalMinimum = minimums.reduce((sum, width) => sum + width, 0);
    const wrappable = measuredWidths.map((width, index) => width - minimums[index]!);
    const totalWrappable = wrappable.reduce((sum, width) => sum + width, 0);
    if (totalMinimum <= innerWidth && totalWrappable > 0) {
      const spare = innerWidth - totalMinimum;
      return minimums.map(
        (minimum, index) => minimum + (wrappable[index]! / totalWrappable) * spare,
      );
    }
  }
  return measuredWidths.map((width) => (width / totalNatural) * innerWidth);
}

/** The longest space-separated word, which a segment must fit without breaking it. */
export function longestWord(label: string): string {
  return label
    .split(/\s+/)
    .reduce((longest, word) => (word.length > longest.length ? word : longest), "");
}
