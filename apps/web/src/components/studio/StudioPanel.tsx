import { resolvePathLinkTarget } from "@t3tools/shared/fileLinks";
import { ArrowLeft, Check, DownloadIcon, PencilLine, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";
import { useStableCallback } from "~/hooks/useStableCallback";
import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { useAtomCommand } from "~/state/use-atom-command";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { useRightPanelStore } from "~/rightPanelStore";
import { projectEnvironment } from "~/state/projects";

import {
  FileSurfaceAction,
  FileSurfaceFailure,
  FileSurfaceLoading,
} from "../files/fileSurfaceChrome";
import { useProjectEntriesQuery, useProjectFileQuery } from "../files/projectFilesQueryState";
import {
  preparePopupDocument,
  StudioDesignStage,
  StudioFullscreen,
  StudioPopupWindow,
} from "./StudioDesignViewer";
import { useStudioFileSaver } from "./StudioDownloadButton";
import {
  parseStudioManifest,
  STUDIO_MANIFEST_NAME,
  STUDIO_ROOT,
  type StudioManifest,
  type StudioVariant,
  studioCompareDefault,
  studioLatestVersion,
  studioSetPaths,
  studioShownVariant,
  studioVariantKind,
  studioViewedVersion,
  type StudioViewedVersion,
  withStudioFeedback,
  withStudioFixRequest,
  withStudioMixRequest,
  withStudioPicked,
  withStudioPickLine,
  withStudioRestoreLine,
} from "./studioManifest";
import type { StudioCheckIssue } from "./studioChecks";
import { StudioChecksBadge } from "./StudioChecksBadge";
import { StudioMixTray } from "./StudioMixTray";
import {
  type NewStudioPin,
  type StudioPin,
  type StudioPinKind,
  studioClientPins,
} from "./studioPins";
import { StudioSetPicker } from "./StudioSetPicker";
import { useStudioSetSummaries } from "./studioSetSummaries";
import { type StudioContext, showToast, StudioVariantPreview } from "./StudioVariantPreview";
import { STUDIO_PAGE_WIDTH, type StudioWidthMode } from "./studioZoom";
import { type StudioClientComments, useStudioClientComments } from "./useStudioClientComments";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

function ScaledThumbnail(props: { readonly fit: boolean; readonly children: React.ReactNode }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const attach = (element: HTMLDivElement | null) => {
    if (element === null) return;
    return observeResize(element, () =>
      setSize({ width: element.clientWidth, height: element.clientHeight }),
    );
  };
  const scale = size === null ? 0 : size.width / STUDIO_PAGE_WIDTH;
  return (
    <div ref={attach} className="pointer-events-none relative size-full overflow-hidden">
      {!props.fit ? (
        <div className="flex size-full flex-col">{props.children}</div>
      ) : size !== null ? (
        <div
          className="absolute top-0 left-0 flex origin-top-left flex-col"
          style={{
            width: STUDIO_PAGE_WIDTH,
            height: size.height / scale,
            transform: `scale(${scale})`,
          }}
        >
          {props.children}
        </div>
      ) : null}
    </div>
  );
}

function StudioExportButton(
  props: StudioContext & { readonly setPath: string; readonly variant: StudioVariant },
) {
  const [saving, setSaving] = useState(false);
  const saveFile = useStudioFileSaver(
    props,
    resolvePathLinkTarget(`${props.setPath}/${props.variant.file}`, props.cwd),
  );
  const exportFile = () =>
    saveFile(props.variant.file.split("/").at(-1) ?? props.variant.file, document);
  return (
    <FileSurfaceAction
      label={saving ? "Preparing file…" : "Export file"}
      disabled={saving}
      onPress={() => {
        setSaving(true);
        void exportFile()
          .catch((cause: unknown) =>
            showToast(
              "error",
              "Could not export file",
              cause instanceof Error ? cause.message : undefined,
            ),
          )
          .finally(() => setSaving(false));
      }}
    >
      <DownloadIcon className="size-3.5" />
    </FileSurfaceAction>
  );
}

function StudioPickButton(props: {
  readonly picked: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Button
      type="button"
      size="xs"
      variant={props.picked ? "default" : "outline"}
      aria-pressed={props.picked}
      disabled={props.disabled}
      onClick={props.onPress}
    >
      {props.picked ? <Check /> : null}
      {props.picked ? "Picked" : "Pick"}
    </Button>
  );
}

function StudioVariantBadges(props: {
  readonly manifest: StudioManifest;
  readonly variant: StudioVariant;
}) {
  return props.manifest.recommended === props.variant.id ? (
    <Badge variant="info" size="sm">
      Recommended
    </Badge>
  ) : null;
}

function StudioFeedback(props: {
  readonly manifest: StudioManifest;
  readonly variant: StudioVariant;
  /** The earlier version the comment will be about, or null for the latest. */
  readonly version: StudioViewedVersion;
  readonly comment: string;
  readonly pins: readonly StudioPin[];
  readonly onCommentChange: (comment: string) => void;
  readonly onRemovePin: (id: number) => void;
  readonly onSend: () => void;
  readonly asking: boolean;
  readonly onAskNow: () => void;
  readonly clientComments: Pick<StudioClientComments, "watching" | "refreshing" | "refresh">;
}) {
  const { variant } = props;
  const empty = props.comment.trim().length === 0 && props.pins.length === 0;
  return (
    <div className="flex min-w-60 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2 text-xs">
        <span className="shrink-0 font-semibold">{variant.id}</span>
        <span className="min-w-0 truncate font-medium">{variant.title}</span>
        <StudioVariantBadges manifest={props.manifest} variant={variant} />
        {props.version === null ? null : (
          <Badge variant="outline" size="sm">
            Viewing v{props.version}
          </Badge>
        )}
      </div>
      {variant.note ? <p className="text-muted-foreground text-xs">{variant.note}</p> : null}
      {props.clientComments.watching > 0 ? (
        <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
          <span className="size-2 shrink-0 rounded-full bg-warning" aria-hidden />
          <span className="min-w-0 flex-1">
            {props.clientComments.watching === 1
              ? "1 link from this set takes comments"
              : `${props.clientComments.watching} links from this set take comments`}
          </span>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label="Refresh client comments"
            title="Refresh client comments"
            disabled={props.clientComments.refreshing}
            onClick={props.clientComments.refresh}
          >
            {props.clientComments.refreshing ? <Spinner /> : <RefreshCw className="size-3" />}
          </Button>
        </div>
      ) : null}
      {props.pins.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label={`Pinned comments on option ${variant.id}`}>
          {props.pins.map((pin) => (
            <li key={pin.id} className="flex items-start gap-1.5 text-xs">
              <span
                className={cn(
                  "mt-px flex size-4 shrink-0 items-center justify-center rounded-full font-semibold text-3xs",
                  pin.author === undefined
                    ? "bg-primary text-primary-foreground"
                    : "bg-warning text-white",
                )}
              >
                {pin.author === undefined
                  ? pin.number
                  : pin.author.trim().charAt(0).toUpperCase() || "?"}
              </span>
              <span className="min-w-0 flex-1 break-words">
                {pin.version === null ? null : (
                  <span className="mr-1 text-muted-foreground">v{pin.version}</span>
                )}
                {pin.author === undefined ? null : (
                  <span className="mr-1 font-medium text-warning-foreground">
                    {pin.author} · via link
                  </span>
                )}
                {pin.comment}
              </span>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={
                  pin.author === undefined
                    ? `Remove pin ${pin.number} on option ${variant.id}${pin.version === null ? "" : ` v${pin.version}`}`
                    : `Hide ${pin.author}'s comment on option ${variant.id}`
                }
                title={pin.author === undefined ? undefined : "Hide here. It stays on the link."}
                onClick={() => props.onRemovePin(pin.id)}
              >
                <X className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <Textarea
        size="sm"
        aria-label={`Comment on option ${variant.id}`}
        placeholder={`What should change in option ${variant.id}?`}
        value={props.comment}
        onChange={(event) => props.onCommentChange(event.target.value)}
      />
      <div className="flex justify-end gap-1.5">
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={empty || props.asking}
          onClick={props.onSend}
        >
          Add to message
        </Button>
        <Button type="button" size="xs" disabled={empty || props.asking} onClick={props.onAskNow}>
          {props.asking ? <Spinner /> : null}
          Ask now
        </Button>
      </div>
    </div>
  );
}

function StudioSet(
  props: StudioContext & {
    readonly setPath: string;
    readonly composerDraftTarget: ScopedThreadRef | DraftId;
    readonly onSendMessage: ((text: string) => Promise<void>) | undefined;
  },
) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [askingId, setAskingId] = useState<string | null>(null);
  const [comments, setComments] = useState<Readonly<Record<string, string>>>({});
  const [saving, setSaving] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [pageWidth, setPageWidth] = useState<StudioWidthMode>("desktop");
  const [sliders, setSliders] = useState<Readonly<Record<string, number>>>({});
  const [comparing, setComparing] = useState(false);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [versions, setVersions] = useState<Readonly<Record<string, number>>>({});
  const [pinMode, setPinMode] = useState<StudioPinKind | null>(null);
  const [pins, setPins] = useState<readonly StudioPin[]>([]);
  const nextPinId = useRef(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [popup, setPopup] = useState<Window | null>(null);
  const popupRef = useRef<Window | null>(null);
  const closePopup = useStableCallback(() => {
    popupRef.current?.close();
    popupRef.current = null;
    setPopup(null);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the popup is an OS window React cannot unmount
  useEffect(() => () => popupRef.current?.close(), []);
  const manifestPath = `${props.setPath}/${STUDIO_MANIFEST_NAME}`;
  const file = useProjectFileQuery(
    props.environmentId,
    props.cwd,
    manifestPath,
    true,
    props.readRevision,
  );
  const writeFile = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const clientComments = useStudioClientComments(props.environmentId, props.setPath);

  if (file.data === null) {
    return file.error === null ? (
      <FileSurfaceLoading />
    ) : (
      <FileSurfaceFailure message={file.error} />
    );
  }
  const contents = file.data.contents;
  const manifest = parseStudioManifest(contents);
  if (manifest === null) {
    return <FileSurfaceFailure message={`${manifestPath} is not a valid Studio file.`} />;
  }

  const clientPins = studioClientPins(
    clientComments.comments,
    manifest.variants,
    props.setPath,
    clientComments.dismissed,
  );
  const allPins = [...pins, ...clientPins];
  // Client pins are hidden here, never deleted from the link.
  const forgetPins = (sent: readonly StudioPin[]) => {
    const local = new Set(
      sent.filter((pin) => pin.clientCommentId === undefined).map((pin) => pin.id),
    );
    setPins((current) => current.filter((pin) => !local.has(pin.id)));
    clientComments.dismiss(
      sent.flatMap((pin) => (pin.clientCommentId === undefined ? [] : [pin.clientCommentId])),
    );
  };
  const removePin = (id: number) => forgetPins(allPins.filter((pin) => pin.id === id));

  const viewedVersion = (variant: StudioVariant) =>
    studioViewedVersion(variant, versions[variant.id]);
  const setVersion = (variantId: string, version: StudioViewedVersion) =>
    setVersions((current) => {
      const rest = { ...current };
      delete rest[variantId];
      return version === null ? rest : { ...rest, [variantId]: version };
    });

  const updatePrompt = (update: (prompt: string) => string) => {
    const store = useComposerDraftStore.getState();
    const prompt = store.getComposerDraft(props.composerDraftTarget)?.prompt ?? "";
    store.setPrompt(props.composerDraftTarget, update(prompt));
  };

  const togglePick = async (variant: StudioVariant) => {
    const picked = manifest.picked === variant.id ? null : variant;
    const next = withStudioPicked(contents, picked?.id ?? null);
    if (next === null) return;
    setSaving(true);
    const result = await writeFile({
      environmentId: props.environmentId,
      input: { cwd: props.cwd, relativePath: manifestPath, contents: next },
    });
    setSaving(false);
    if (result._tag !== "Success") {
      showToast("error", "Could not save your pick");
      return;
    }
    file.refresh();
    updatePrompt((prompt) =>
      withStudioPickLine(
        prompt,
        manifest,
        props.setPath,
        picked,
        picked === null ? null : viewedVersion(picked),
      ),
    );
    showToast(
      "success",
      picked === null ? "Pick cleared" : `Option ${picked.id} picked`,
      "Your message has been updated. Send it when you're ready.",
    );
  };

  const restoreVersion = (variant: StudioVariant, version: number) => {
    updatePrompt((prompt) =>
      withStudioRestoreLine(prompt, manifest, props.setPath, variant, version),
    );
    showToast(
      "success",
      `Restore of option ${variant.id} v${version} added to your message`,
      "Send it and the agent will make it the latest version.",
    );
  };

  const addPin = (pin: NewStudioPin) => {
    const id = nextPinId.current++;
    setPins((current) => [
      ...current,
      {
        ...pin,
        id,
        number:
          Math.max(
            0,
            ...current
              .filter((other) => other.variantId === pin.variantId && other.version === pin.version)
              .map((other) => other.number),
          ) + 1,
      },
    ]);
  };
  const commentPins = (variant: StudioVariant) =>
    allPins.filter((pin) => pin.kind === "comment" && pin.variantId === variant.id);
  const keptParts = pins.filter((pin) => pin.kind === "keep");

  const sendFeedback = (variant: StudioVariant) => {
    const own = commentPins(variant);
    updatePrompt((prompt) =>
      withStudioFeedback(prompt, manifest, props.setPath, variant, {
        comment: comments[variant.id] ?? "",
        version: viewedVersion(variant),
        pins: own,
      }),
    );
    forgetPins(own);
    setComments((current) => ({ ...current, [variant.id]: "" }));
    showToast(
      "success",
      own.length > 0 ? "Comments added to your message" : "Comment added to your message",
    );
  };

  const askNow = async (variant: StudioVariant) => {
    const onSendMessage = props.onSendMessage;
    if (props.draft || onSendMessage === undefined) {
      sendFeedback(variant);
      return;
    }
    const own = commentPins(variant);
    const comment = comments[variant.id] ?? "";
    const text = withStudioFeedback("", manifest, props.setPath, variant, {
      comment,
      version: viewedVersion(variant),
      pins: own,
    });
    if (text.length === 0) return;
    setAskingId(variant.id);
    try {
      await onSendMessage(text);
    } catch (cause) {
      setAskingId(null);
      showToast(
        "error",
        "Could not send to the agent",
        cause instanceof Error ? cause.message : undefined,
      );
      return;
    }
    setAskingId(null);
    forgetPins(own);
    setComments((current) =>
      current[variant.id] === comment ? { ...current, [variant.id]: "" } : current,
    );
    showToast("success", `Sent your comments on option ${variant.id} to the agent`);
  };

  const mixParts = () => {
    const parts = keptParts.flatMap((pin) => {
      const variant = manifest.variants.find((candidate) => candidate.id === pin.variantId);
      return variant === undefined ? [] : [{ variant, pin }];
    });
    updatePrompt((prompt) => withStudioMixRequest(prompt, manifest, props.setPath, parts));
    setPins((current) => current.filter((pin) => pin.kind !== "keep"));
    setPinMode((mode) => (mode === "keep" ? null : mode));
    showToast(
      "success",
      "Mix request added to your message",
      "Send it and the agent will add the mixed option to this set.",
    );
  };
  const askToFix = (
    variant: StudioVariant,
    version: StudioViewedVersion,
    issues: readonly StudioCheckIssue[],
  ) => {
    updatePrompt((prompt) =>
      withStudioFixRequest(prompt, manifest, props.setPath, variant, version, issues),
    );
    showToast(
      "success",
      `Fixes for option ${variant.id} added to your message`,
      "Send it when you're ready.",
    );
  };
  const mixTray =
    pinMode === "keep" || keptParts.length > 0 ? (
      <StudioMixTray
        manifest={manifest}
        parts={keptParts}
        keeping={pinMode === "keep"}
        onRemove={(id) => setPins((current) => current.filter((pin) => pin.id !== id))}
        onClear={() => setPins((current) => current.filter((pin) => pin.kind !== "keep"))}
        onMix={mixParts}
      />
    ) : null;

  const focused = manifest.variants.find((variant) => variant.id === focusedId) ?? null;

  if (focused !== null) {
    const shown = studioShownVariant(focused, viewedVersion(focused));
    const kind = studioVariantKind(shown.file);
    const canEdit = kind === "html" || kind === "text";
    const relativePath = `${props.setPath}/${shown.file}`;
    const windowTitle = `${focused.id}: ${focused.title}`;
    const compareVariant = comparing
      ? (manifest.variants.find((variant) => variant.id === compareId) ??
        studioCompareDefault(manifest, focused.id))
      : null;
    const stage = {
      ...props,
      manifest,
      variant: focused,
      compare: compareVariant,
      onCompareChange: setComparing,
      zoom,
      onZoomChange: setZoom,
      pageWidth,
      onPageWidthChange: setPageWidth,
      sliders,
      onSliderChange: (variantId: string, version: number | null) =>
        setSliders((current) => {
          const rest = { ...current };
          delete rest[variantId];
          return version === null ? rest : { ...rest, [variantId]: version };
        }),
      saving,
      onSelect: setFocusedId,
      onSelectCompare: setCompareId,
      versions,
      onVersionChange: setVersion,
      onRestore: restoreVersion,
      onTogglePick: (variant: StudioVariant) => void togglePick(variant),
      pinMode,
      onPinModeChange: setPinMode,
      pins: allPins,
      onAddPin: addPin,
      onAskToFix: askToFix,
    };
    const feedbackVariants =
      compareVariant === null || compareVariant.id === focused.id
        ? [focused]
        : [focused, compareVariant];
    const popOut = () => {
      const name = props.setPath
        .split("/")
        .at(-1)
        ?.replace(/[^\w-]/g, "-");
      const next = window.open("", `gradespace-studio-${name}`, "popup,width=1400,height=900");
      if (next === null) {
        showToast("error", "Allow pop-ups to open designs in a new window");
        return;
      }
      preparePopupDocument(next, windowTitle);
      popupRef.current = next;
      setPopup(next);
      setFullscreen(false);
    };
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {popup !== null ? (
          <>
            <StudioPopupWindow popup={popup} title={windowTitle} onClosed={closePopup}>
              <StudioDesignStage {...stage} native />
            </StudioPopupWindow>
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-4 text-center text-muted-foreground text-xs">
              <span>Showing in a separate window</span>
              <Button type="button" size="xs" variant="outline" onClick={closePopup}>
                Bring back
              </Button>
            </div>
          </>
        ) : fullscreen ? (
          <StudioFullscreen onClose={() => setFullscreen(false)} busy={pinMode !== null}>
            <StudioDesignStage
              {...stage}
              onPopOut={popOut}
              onExitFullscreen={() => setFullscreen(false)}
            />
          </StudioFullscreen>
        ) : (
          <StudioDesignStage
            {...stage}
            leading={
              <FileSurfaceAction
                label="Back to all options"
                onPress={() => {
                  setFocusedId(null);
                  setVersions({});
                  setSliders({});
                }}
              >
                <ArrowLeft className="size-3.5" />
              </FileSurfaceAction>
            }
            trailing={
              <FileSurfaceAction
                label={canEdit ? "Open to edit" : "Open in Files"}
                onPress={() =>
                  useRightPanelStore.getState().openFile(props.threadRef, relativePath)
                }
              >
                <PencilLine className="size-3.5" />
              </FileSurfaceAction>
            }
            onFullscreen={() => setFullscreen(true)}
            onPopOut={popOut}
          />
        )}
        <div className="flex max-h-[45%] shrink-0 flex-wrap gap-x-3 gap-y-3 overflow-y-auto border-t p-2">
          {mixTray}
          {feedbackVariants.map((variant) => (
            <StudioFeedback
              key={variant.id}
              manifest={manifest}
              variant={variant}
              version={viewedVersion(variant)}
              comment={comments[variant.id] ?? ""}
              pins={commentPins(variant)}
              onCommentChange={(comment) =>
                setComments((current) => ({ ...current, [variant.id]: comment }))
              }
              onRemovePin={removePin}
              onSend={() => sendFeedback(variant)}
              asking={askingId === variant.id}
              onAskNow={() => void askNow(variant)}
              clientComments={clientComments}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] content-start gap-3 overflow-y-auto p-3">
        {manifest.variants.map((variant) => {
          const kind = studioVariantKind(variant.file);
          const picked = manifest.picked === variant.id;
          return (
            <div
              key={variant.id}
              className={cn(
                "flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card",
                picked && "border-primary",
              )}
            >
              <button
                type="button"
                aria-label={`Open option ${variant.id}: ${variant.title}`}
                className="aspect-[4/3] w-full cursor-pointer overflow-hidden border-b bg-background"
                onClick={() => {
                  setZoom(null);
                  setFocusedId(variant.id);
                }}
              >
                <ScaledThumbnail fit={kind === "html"}>
                  <StudioVariantPreview {...props} variant={variant} thumbnail />
                </ScaledThumbnail>
              </button>
              <div className="flex flex-1 flex-col gap-1 p-2">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="shrink-0 font-semibold">{variant.id}</span>
                  <span className="min-w-0 truncate font-medium">{variant.title}</span>
                  <StudioVariantBadges manifest={manifest} variant={variant} />
                  {studioLatestVersion(variant) > 1 ? (
                    <Badge variant="outline" size="sm">
                      v{studioLatestVersion(variant)}
                    </Badge>
                  ) : null}
                </div>
                {variant.note ? (
                  <p className="line-clamp-2 text-muted-foreground text-xs">{variant.note}</p>
                ) : null}
                <div className="mt-auto flex items-center justify-between gap-1 pt-1">
                  <StudioPickButton
                    picked={picked}
                    disabled={saving}
                    onPress={() => void togglePick(variant)}
                  />
                  <div className="flex min-w-0 items-center gap-1">
                    <StudioChecksBadge
                      {...props}
                      variant={variant}
                      optionLabel={variant.id}
                      onAskToFix={(issues) => askToFix(variant, null, issues)}
                    />
                    <StudioExportButton {...props} variant={variant} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {mixTray === null ? null : <div className="shrink-0 border-t p-2">{mixTray}</div>}
    </div>
  );
}

export default function StudioPanel(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly threadRef: ScopedThreadRef;
  readonly composerDraftTarget: ScopedThreadRef | DraftId;
  readonly workspaceMutationId: string | null;
  /** A set opened from elsewhere, such as a chat card. */
  readonly target?: { readonly setPath: string; readonly requestId: number } | undefined;
  readonly onSendMessage?: ((text: string) => Promise<void>) | undefined;
}) {
  const [selected, setSelected] = useState<{ path: string; requestId: number } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [focusCount, setFocusCount] = useState(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- rereads the set when the window regains focus, since files can change outside agent turns
  useEffect(() => {
    const onFocus = () => setFocusCount((count) => count + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
  const readRevision = `${props.workspaceMutationId ?? ""}:${focusCount}`;
  const entries = useProjectEntriesQuery(props.environmentId, props.cwd, STUDIO_ROOT, readRevision);
  const sets = studioSetPaths(entries.data?.entries ?? []);
  const summaries = useStudioSetSummaries(props.environmentId, props.cwd, sets, readRevision);
  const target = props.target;
  const setPath =
    target !== undefined && (selected === null || target.requestId > selected.requestId)
      ? target.setPath
      : selected !== null && sets.includes(selected.path)
        ? selected.path
        : (summaries.find((set) => showArchived || !set.archived)?.path ?? sets[0]);
  const context = {
    environmentId: props.environmentId,
    cwd: props.cwd,
    threadRef: props.threadRef,
    draft: typeof props.composerDraftTarget === "string",
    workspaceMutationId: props.workspaceMutationId,
    readRevision,
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-studio-panel>
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        {setPath === undefined ? (
          <span className="min-w-0 flex-1 px-1 font-medium text-xs">Studio</span>
        ) : (
          <div className="min-w-0 flex-1">
            <StudioSetPicker
              environmentId={props.environmentId}
              cwd={props.cwd}
              sets={summaries}
              setPath={setPath}
              showArchived={showArchived}
              onShowArchivedChange={setShowArchived}
              onSelect={(path) => setSelected({ path, requestId: target?.requestId ?? 0 })}
              onChanged={(gone) => {
                if (gone === setPath) {
                  const next = summaries.find(
                    (set) => set.path !== gone && (showArchived || !set.archived),
                  );
                  // Pinned to the request, so a chat card's set does not take over again.
                  setSelected(
                    next === undefined
                      ? null
                      : { path: next.path, requestId: target?.requestId ?? 0 },
                  );
                }
                setFocusCount((count) => count + 1);
              }}
            />
          </div>
        )}
        <FileSurfaceAction label="Refresh" onPress={() => setFocusCount((count) => count + 1)}>
          <RefreshCw className="size-3.5" />
        </FileSurfaceAction>
      </div>
      {setPath !== undefined ? (
        <StudioSet
          key={setPath}
          {...context}
          setPath={setPath}
          composerDraftTarget={props.composerDraftTarget}
          onSendMessage={props.onSendMessage}
        />
      ) : entries.isPending && entries.data === null ? (
        <div className="flex min-h-0 flex-1 items-center justify-center text-muted-foreground">
          <Spinner size="lg" />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-muted-foreground text-sm">
          No options yet. Ask for a design, deck or piece of writing, and the options will appear
          here to compare.
        </div>
      )}
    </div>
  );
}
