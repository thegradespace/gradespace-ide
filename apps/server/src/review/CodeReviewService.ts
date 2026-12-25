import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { limitSection } from "@t3tools/provider-core/server/textGenerationUtils";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";

import * as ProjectStore from "../orchestration-v2/ProjectStore.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import { normalizeCodeReviewFindings } from "./codeReviewNormalize.ts";
import * as ReviewService from "./ReviewService.ts";
import { TextGenerationError } from "@t3tools/contracts/git";
import type { CodeReviewError, CodeReviewInput, CodeReviewResult } from "@t3tools/contracts/review";

const CODE_REVIEW_PATCH_MAX_CHARS = 100_000;

/** Has a separate model review a workspace's local changes and report findings. */
export class CodeReviewService extends Context.Service<
  CodeReviewService,
  {
    readonly reviewChanges: (
      input: CodeReviewInput,
    ) => Effect.Effect<CodeReviewResult, CodeReviewError>;
  }
>()("t3/review/CodeReviewService") {}

const make = Effect.gen(function* () {
  const review = yield* ReviewService.ReviewService;
  const projects = yield* ProjectStore.ProjectStoreV2;
  const serverSettings = yield* ServerSettings.ServerSettingsService;
  const providerRegistry = yield* ProviderRegistry.ProviderRegistry;
  const textGeneration = yield* TextGeneration.TextGeneration;

  const reviewChanges: CodeReviewService["Service"]["reviewChanges"] = Effect.fn(
    "CodeReviewService.reviewChanges",
  )(function* (input) {
    const preview = yield* review.getDiffPreview({
      cwd: input.cwd,
      sourceKind: input.sourceKind,
      ...(input.baseRef === undefined ? {} : { baseRef: input.baseRef }),
      ...(input.ignoreWhitespace === undefined ? {} : { ignoreWhitespace: input.ignoreWhitespace }),
    });
    const source = preview.sources.find((candidate) => candidate.kind === input.sourceKind);
    const changedFiles = (source?.files ?? []).map((file) => file.path);
    if (source === undefined || changedFiles.length === 0) {
      return yield* new TextGenerationError({
        operation: "generateCodeReview",
        detail: "There are no changes to review.",
      });
    }

    const [settings, providers, projectId] = yield* Effect.all(
      [
        serverSettings.getSettings.pipe(
          Effect.mapError(
            (cause) =>
              new TextGenerationError({
                operation: "generateCodeReview",
                detail: "Could not read the server settings.",
                cause,
              }),
          ),
        ),
        providerRegistry.getProviders,
        // A worktree is not a project's root; it then reviews with the global settings.
        projects.findActiveByWorkspaceRoot(input.cwd).pipe(
          Effect.map((project) => Option.getOrNull(project)?.projectId ?? null),
          Effect.orElseSucceed(() => null),
        ),
      ],
      { concurrency: "unbounded" },
    );
    const modelSelection = ServerSettings.resolveReviewGuideModelSelection(
      resolveProjectSettings(settings, projectId).settings,
      providers,
      projectId,
    );
    const patch = limitSection(source.diff, CODE_REVIEW_PATCH_MAX_CHARS);
    const truncated = source.truncated || patch !== source.diff;
    const generated = yield* textGeneration.generateCodeReview({
      cwd: input.cwd,
      baseRevision: source.kind === "working-tree" ? "HEAD" : (source.mergeBase ?? null),
      changedFiles,
      patch,
      patchTruncated: truncated,
      modelSelection,
      projectId,
    });
    return {
      findings: normalizeCodeReviewFindings(generated, new Set(changedFiles)),
      reviewedAt: DateTime.formatIso(DateTime.makeUnsafe(yield* Clock.currentTimeMillis)),
      modelSelection,
      truncated,
    };
  });

  return CodeReviewService.of({ reviewChanges });
});

export const layer = Layer.effect(CodeReviewService, make);
