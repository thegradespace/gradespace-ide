import { T, useGT, plural, part } from "gt-react";
import { XIcon } from "lucide-react";

import { cn } from "~/lib/utils";

import { Badge } from "../ui/badge";
import { Button, InlineButton } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Spinner } from "../ui/spinner";
import { type DiffReviewEntry, useDiffReviewStore } from "./diffReviewStore";
import type { CodeReviewFinding, CodeReviewFindingKind } from "@t3tools/contracts/review";

const KIND_VARIANT = {
  bug: "error",
  security: "warning",
  tests: "info",
  nit: "outline",
} as const satisfies Record<CodeReviewFindingKind, string>;

export function DiffReviewPane({
  reviewKey,
  entry,
  canFix,
  onReview,
  onFix,
  onRevealFile,
  onClose,
}: {
  reviewKey: string;
  entry: DiffReviewEntry;
  canFix: boolean;
  onReview: () => void;
  onFix: (findings: ReadonlyArray<CodeReviewFinding>) => void;
  onRevealFile: (filePath: string) => void;
  onClose: () => void;
}) {
  const gt = useGT();
  const toggle = useDiffReviewStore((store) => store.toggle);
  const setFindingState = useDiffReviewStore((store) => store.setState);
  const kindLabel: Record<CodeReviewFindingKind, string> = {
    bug: gt({ context: "kind of code review finding" })`Bug`,
    security: gt({ context: "kind of code review finding" })`Security`,
    tests: gt({ context: "kind of code review finding" })`Tests`,
    nit: gt({ context: "kind of code review finding: a small style point" })`Nit`,
  };

  const findings = entry.status === "done" ? entry.result.findings : [];
  const states = entry.status === "done" ? entry.states : {};
  const selected = entry.status === "done" ? entry.selected : [];
  const open = findings.filter((finding) => (states[finding.id] ?? "open") === "open");
  const chosen = open.filter((finding) => selected.includes(finding.id));

  return (
    <aside
      aria-label={gt`Review findings`}
      className={cn(
        "flex max-h-[45%] min-h-0 shrink-0 flex-col border-b border-border/60 bg-background",
        "@[44rem]/diff-body:order-last @[44rem]/diff-body:max-h-none @[44rem]/diff-body:w-80 @[44rem]/diff-body:border-b-0 @[44rem]/diff-body:border-l",
      )}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border/60 px-3 py-1.5 text-xs">
        <p className="min-w-0 flex-1 truncate font-medium">
          {entry.status === "running"
            ? gt`Reviewing changes…`
            : entry.status === "failed"
              ? gt`Review did not finish`
              : gt`${plural(
                  { count: open.length },
                  {
                    one: part`${{ count: open.length }} finding`,
                    other: part`${{ count: open.length }} findings`,
                  },
                )}`}
        </p>
        {entry.status !== "running" && (
          <InlineButton onClick={onReview}>{gt`Review again`}</InlineButton>
        )}
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={gt`Close review`}
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </div>

      {entry.status === "running" ? (
        <div className="flex items-start gap-2 px-3 py-3 text-xs text-muted-foreground">
          <Spinner className="mt-0.5 size-3.5 shrink-0" />
          <p>
            <T>
              A separate reviewer is reading the changes. This can take a few minutes. You can keep
              working.
            </T>
          </p>
        </div>
      ) : entry.status === "failed" ? (
        <p className="px-3 py-3 text-xs text-error/80">{entry.message}</p>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-auto">
            {entry.result.truncated && (
              <p className="border-b border-border/60 bg-muted/40 px-3 py-1.5 text-2xs text-muted-foreground">
                <T>The changes were too large to send in full, so some may not be covered.</T>
              </p>
            )}
            {findings.length === 0 ? (
              <p className="px-3 py-3 text-xs text-muted-foreground">
                <T>No problems found in these changes.</T>
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {findings.map((finding) => {
                  const state = states[finding.id] ?? "open";
                  const where =
                    finding.line === null ? finding.file : `${finding.file}:${finding.line}`;
                  return (
                    <li
                      key={finding.id}
                      className={cn("flex gap-2 px-3 py-2", state !== "open" && "opacity-60")}
                    >
                      <Checkbox
                        className="mt-0.5"
                        aria-label={gt`Include: ${{ title: finding.title }}`}
                        checked={state === "open" && selected.includes(finding.id)}
                        disabled={state !== "open"}
                        onCheckedChange={(checked) =>
                          toggle(reviewKey, finding.id, checked === true)
                        }
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge size="sm" variant={KIND_VARIANT[finding.kind]}>
                            {kindLabel[finding.kind]}
                          </Badge>
                          {state === "sent" && (
                            <Badge size="sm" variant="success">{gt`Sent to fix`}</Badge>
                          )}
                          {state === "dismissed" && (
                            <Badge size="sm" variant="secondary">{gt`Dismissed`}</Badge>
                          )}
                        </div>
                        <p className="text-xs font-medium wrap-break-word">{finding.title}</p>
                        <p className="text-xs text-muted-foreground wrap-break-word">
                          {finding.detail}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs">
                          <InlineButton onClick={() => onRevealFile(finding.file)}>
                            {where}
                          </InlineButton>
                          <InlineButton
                            onClick={() =>
                              setFindingState(
                                reviewKey,
                                [finding.id],
                                state === "open" ? "dismissed" : "open",
                              )
                            }
                          >
                            {state === "open" ? gt`Dismiss` : gt`Bring back`}
                          </InlineButton>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {findings.length > 0 && (
            <div className="flex shrink-0 items-center gap-2 border-t border-border/60 px-3 py-2">
              <p className="min-w-0 flex-1 truncate text-2xs text-muted-foreground">
                {gt`Reviewed by ${{ model: entry.result.modelSelection.model }}`}
              </p>
              <Button
                type="button"
                size="compact"
                disabled={!canFix || chosen.length === 0}
                onClick={() => onFix(chosen)}
              >
                {gt`Fix selected (${{ count: chosen.length }})`}
              </Button>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
