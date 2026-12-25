import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { ArrowLeftIcon, CheckIcon, CopyIcon, ExternalLinkIcon } from "lucide-react";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { useState } from "react";

import { AppRouteModal, AppRouteModalClose } from "../components/AppRouteModal";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { Spinner } from "../components/ui/spinner";
import { toastManager } from "../components/ui/toast";
import { useComposerDraftStore } from "../composerDraftStore";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import { useHandleNewThread } from "../hooks/useHandleNewThread";
import { useScratchProject } from "../hooks/useScratchProject";
import { useShownThreadRouteTarget } from "../hooks/useShownThreadRouteTarget";
import { useMediaQuery } from "../hooks/useMediaQuery";
import type { MessageResolver } from "../i18n/messages";
import { cn } from "../lib/utils";
import { useThreadShell } from "../state/entities";
import { usePrimaryEnvironmentId } from "../state/environments";
import { environmentServerConfigsAtom, serverEnvironment } from "../state/server";
import { useAtomCommand } from "../state/use-atom-command";
import {
  type CatalogueSkill,
  filterSkills,
  formatDemoDate,
  groupSkillsByJob,
  installCommand,
  installSummary,
  needsInstallBeforeTry,
  recreatePrompt,
  tryItPrompt,
} from "./skillsCatalogue";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";

const failureMessage = (cause: unknown, m: MessageResolver) =>
  cause instanceof Error && cause.message.length > 0
    ? cause.message
    : m(msg("Something went wrong."));

const INSTALL_LABEL = {
  installed: msg("Installed"),
  updateAvailable: msg("Update available"),
  notInstalled: msg("Not installed"),
  outsideApp: msg("Added outside the app"),
} as const;

export function SkillsPage() {
  const gt = useGT();
  const environmentId = usePrimaryEnvironmentId();
  const serverConfig = useAtomValue(environmentServerConfigsAtom).get(
    environmentId ?? ("" as EnvironmentId),
  );
  return (
    <AppRouteModal label={gt`Skills`}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {environmentId !== null && serverConfig?.environment.capabilities.skillPacks === true ? (
          <SkillsCatalogue environmentId={environmentId} />
        ) : (
          <>
            <SkillsHeader />
            <p className="p-5 text-sm text-muted-foreground">
              <T>Update Gradespace on this machine to browse and install skills.</T>
            </p>
          </>
        )}
      </div>
    </AppRouteModal>
  );
}

function SkillsHeader(props: { children?: React.ReactNode }) {
  return (
    <header className="flex min-h-12 shrink-0 items-center gap-2 border-b ps-5 pe-2">
      <h1 className="text-sm font-medium text-foreground">
        <T>Skills</T>
      </h1>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">{props.children}</div>
      <AppRouteModalClose />
    </header>
  );
}

/** The project a new thread should start in: the one shown behind this modal, else none. */
function useBackgroundProjectRef(): ScopedProjectRef | null {
  const { shownTarget } = useShownThreadRouteTarget();
  const shell = useThreadShell(shownTarget?.kind === "server" ? shownTarget.threadRef : null);
  const draft = useComposerDraftStore((state) =>
    shownTarget?.kind === "draft" ? state.getDraftSession(shownTarget.draftId) : null,
  );
  if (shell) return scopeProjectRef(shell.environmentId, shell.projectId);
  if (draft) return scopeProjectRef(draft.environmentId, draft.projectId);
  return null;
}

function SkillsCatalogue(props: { environmentId: EnvironmentId }) {
  const { environmentId } = props;
  const statusQuery = serverEnvironment.skillPacksStatus({ environmentId, input: {} });
  const status = useAtomValue(statusQuery);
  const refresh = useAtomRefresh(statusQuery);
  const [search, setSearch] = useState("");
  const [selectedJob, setSelectedJob] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const wide = useMediaQuery("(min-width: 960px)");
  const gt = useGT();

  const header = (
    <SkillsHeader>
      <div className="w-full max-w-72">
        <Input
          aria-label={gt`Search skills`}
          placeholder={gt`Search skills`}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
      </div>
    </SkillsHeader>
  );

  if (status._tag !== "Success") {
    return (
      <>
        {header}
        <div className="flex flex-col items-start gap-3 p-5 text-sm text-muted-foreground">
          {status.waiting ? <T>Loading skills…</T> : <T>Could not load skills.</T>}
          {status._tag === "Failure" ? (
            <Button variant="outline" size="sm" onClick={refresh}>
              <T>Try again</T>
            </Button>
          ) : null}
        </div>
      </>
    );
  }

  const jobs = groupSkillsByJob(status.value.skills, status.value.jobs ?? []);
  const filtered = filterSkills(jobs, search);
  const searching = search.trim().length > 0;
  const activeJob = searching
    ? null
    : (filtered.find((group) => group.job === selectedJob) ?? filtered[0] ?? null);
  const listed = searching ? filtered.flatMap((group) => group.skills) : (activeJob?.skills ?? []);
  const allSkills = jobs.flatMap((group) => group.skills);
  const selected =
    listed.find((skill) => skill.name === selectedName) ?? (wide ? listed[0] : undefined) ?? null;
  const select = (name: string) => {
    const target = allSkills.find((skill) => skill.name === name);
    if (!target) return;
    setSearch("");
    setSelectedJob(groupSkillsByJob([target])[0]?.job ?? null);
    setSelectedName(name);
  };

  const jobList = (
    <nav aria-label={gt`Jobs`} className="flex flex-col gap-0.5 p-2">
      {jobs.map((group) => (
        <button
          key={group.job}
          type="button"
          aria-current={!searching && activeJob?.job === group.job ? "true" : undefined}
          onClick={() => {
            setSearch("");
            setSelectedJob(group.job);
            setSelectedName(null);
          }}
          className={cn(
            "flex items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm text-muted-foreground outline-hidden ring-ring hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset",
            !searching && activeJob?.job === group.job && "bg-accent text-foreground",
          )}
        >
          {group.job}
          <span className="text-xs tabular-nums text-muted-foreground">{group.skills.length}</span>
        </button>
      ))}
    </nav>
  );

  const skillList = (
    <SkillList
      skills={listed}
      selectedName={selected?.name ?? null}
      onSelect={setSelectedName}
      heading={searching ? gt`${{ count: listed.length }} found` : (activeJob?.job ?? "")}
    />
  );

  const detail = selected ? (
    <SkillDetail
      key={selected.name}
      environmentId={environmentId}
      skill={selected}
      onSelectSkill={select}
      onInstalled={refresh}
      allSkills={allSkills}
      {...(wide ? {} : { onBack: () => setSelectedName(null) })}
    />
  ) : null;

  if (!wide) {
    return (
      <>
        {header}
        <ScrollArea className="min-h-0 flex-1">
          {detail ?? (
            <>
              {searching ? null : (
                <div className="flex gap-1.5 overflow-x-auto border-b p-2">
                  {jobs.map((group) => (
                    <Button
                      key={group.job}
                      size="sm-pill"
                      variant={activeJob?.job === group.job ? "secondary" : "ghost"}
                      onClick={() => setSelectedJob(group.job)}
                    >
                      {group.job}
                    </Button>
                  ))}
                </div>
              )}
              {skillList}
            </>
          )}
        </ScrollArea>
      </>
    );
  }

  return (
    <>
      {header}
      <div className="grid min-h-0 flex-1 grid-cols-[176px_300px_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col border-e">
          <ScrollArea className="min-h-0">{jobList}</ScrollArea>
        </div>
        <div className="flex min-h-0 flex-col border-e">
          <ScrollArea className="min-h-0">{skillList}</ScrollArea>
        </div>
        <ScrollArea className="min-h-0">
          {detail ?? (
            <p className="p-6 text-sm text-muted-foreground">
              <T>No skills match that search.</T>
            </p>
          )}
        </ScrollArea>
      </div>
    </>
  );
}

function SkillList(props: {
  skills: ReadonlyArray<CatalogueSkill>;
  selectedName: string | null;
  onSelect: (name: string) => void;
  heading: string;
}) {
  const messages = useMessages();
  return (
    <div className="flex flex-col gap-1 p-2">
      <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">{props.heading}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {props.skills.map((skill) => {
          const state = installSummary(skill);
          const on = skill.name === props.selectedName;
          return (
            <li key={skill.name}>
              <button
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => props.onSelect(skill.name)}
                className={cn(
                  "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left outline-hidden ring-ring hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset",
                  on && "bg-accent",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs text-primary">{skill.name}</span>
                  {skill.showcase?.demo?.minutes ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      <T>
                        ~<Var>{skill.showcase.demo.minutes}</Var> min
                      </T>
                    </span>
                  ) : null}
                </span>
                <span className={cn("text-sm", on ? "text-foreground" : "text-foreground/85")}>
                  {skill.showcase?.line ?? skill.description}
                </span>
                <span
                  className={cn(
                    "text-xs",
                    state === "installed" ? "text-success" : "text-muted-foreground",
                  )}
                >
                  {messages(INSTALL_LABEL[state])}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CopyRow(props: { text: string; label: string }) {
  const { copyToClipboard, isCopied } = useCopyToClipboard();
  return (
    <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-2 ps-3">
      <code className="min-w-0 flex-1 font-mono text-xs leading-5 break-words text-foreground">
        {props.text}
      </code>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={props.label}
        onClick={() => copyToClipboard(props.text, undefined)}
      >
        {isCopied ? <CheckIcon className="text-success" /> : <CopyIcon />}
      </Button>
    </div>
  );
}

function SkillDetail(props: {
  environmentId: EnvironmentId;
  skill: CatalogueSkill;
  allSkills: ReadonlyArray<CatalogueSkill>;
  onSelectSkill: (name: string) => void;
  onInstalled: () => void;
  onBack?: () => void;
}) {
  const { skill, environmentId } = props;
  const showcase = skill.showcase;
  const demo = showcase?.demo;
  const state = installSummary(skill);
  const install = useAtomCommand(serverEnvironment.installSkillPacks, { reportFailure: false });
  const allowed = useAtomValue(serverEnvironment.installSkillPacks.permissionAtom(environmentId));
  const { handleNewThread, defaultProjectRef } = useHandleNewThread();
  const { openScratchProject } = useScratchProject();
  const backgroundProject = useBackgroundProjectRef();
  const { copyToClipboard, isCopied } = useCopyToClipboard();
  const [pending, setPending] = useState<"try" | "recreate" | null>(null);
  const related = (showcase?.related ?? []).flatMap(
    (name) => props.allSkills.find((other) => other.name === name) ?? [],
  );
  const recreate = recreatePrompt(skill);
  const gt = useGT();
  const messages = useMessages();

  const openThread = async (prompt: string) => {
    try {
      if (needsInstallBeforeTry(skill)) {
        const result = await install({ environmentId, input: { names: [skill.name] } });
        if (result._tag !== "Success") {
          if (!isAtomCommandInterrupted(result)) {
            toastManager.add({
              type: "error",
              title: messages(msg`Could not install ${{ name: skill.name }}`),
              description: failureMessage(squashAtomCommandFailure(result), messages),
            });
          }
          return;
        }
        props.onInstalled();
        toastManager.add({
          type: "success",
          title: messages(msg`Installed ${{ name: skill.name }}`),
        });
      }
      // The project behind this modal, else the one New thread would use, else the scratch one.
      const project =
        backgroundProject ??
        defaultProjectRef ??
        (await openScratchProject(environmentId).then((scratch) =>
          scratch ? scopeProjectRef(scratch.environmentId, scratch.id) : null,
        ));
      if (project === null) {
        toastManager.add({
          type: "error",
          title: messages(msg("Open a project first, then try the skill")),
        });
        return;
      }
      await handleNewThread(project, { prompt });
    } catch (cause) {
      toastManager.add({
        type: "error",
        title: messages(msg("Could not start a chat with this skill")),
        description: failureMessage(cause, messages),
      });
    }
  };

  const start = async (kind: "try" | "recreate", prompt: string) => {
    if (pending !== null) return;
    setPending(kind);
    await openThread(prompt);
    setPending(null);
  };

  const busy = pending !== null || (needsInstallBeforeTry(skill) && !allowed);

  return (
    <article className="flex flex-col gap-5 p-5 sm:p-6">
      {props.onBack ? (
        <Button variant="ghost" size="sm" className="self-start" onClick={props.onBack}>
          <ArrowLeftIcon />
          <T>All skills</T>
        </Button>
      ) : null}
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs text-muted-foreground">
          <span className="text-primary">{skill.name}</span>
          {showcase ? ` · ${showcase.job}` : null}
          {" · "}
          <span className={state === "installed" ? "text-success" : undefined}>
            {messages(INSTALL_LABEL[state])}
          </span>
          {showcase?.credit ? (
            <>
              {" · "}
              <T>
                by <Var>{showcase.credit.name}</Var>
              </T>
            </>
          ) : null}
        </p>
        <h2 className="text-xl font-semibold text-balance text-foreground sm:text-2xl">
          {showcase?.line ?? skill.name}
        </h2>
        {skill.description ? (
          <p className="max-w-[70ch] text-sm text-muted-foreground">{skill.description}</p>
        ) : null}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={busy}
          onClick={() => void start("try", tryItPrompt(skill))}
          aria-describedby={needsInstallBeforeTry(skill) ? `${skill.name}-install-note` : undefined}
        >
          {pending === "try" ? <Spinner size="sm" /> : null}
          <T>Try it</T>
        </Button>
        {recreate ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void start("recreate", recreate)}
          >
            {pending === "recreate" ? <Spinner size="sm" /> : null}
            <T>Recreate this run</T>
          </Button>
        ) : null}
        <Button variant="outline" onClick={() => copyToClipboard(tryItPrompt(skill), undefined)}>
          {isCopied ? <CheckIcon className="text-success" /> : <CopyIcon />}
          {isCopied ? <T>Copied</T> : <T>Copy prompt</T>}
        </Button>
        {demo?.minutes ? (
          <span className="text-xs text-muted-foreground">
            <T>
              This run took about <Var>{demo.minutes}</Var> min
            </T>
          </span>
        ) : null}
      </div>
      {needsInstallBeforeTry(skill) ? (
        <p id={`${skill.name}-install-note`} className="-mt-3 text-xs text-muted-foreground">
          <T>Try it installs the skill for your agents first.</T>
        </p>
      ) : null}

      {demo ? (
        <SkillDemo skill={skill} />
      ) : (
        <p className="rounded-xl border bg-card/60 p-4 text-sm text-muted-foreground">
          <T>No recorded run yet.</T>
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby={`${skill.name}-other-agents`} className="flex flex-col gap-2">
          <h3
            id={`${skill.name}-other-agents`}
            className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
          >
            <T>Use it in another agent</T>
          </h3>
          <CopyRow text={installCommand(skill)} label={gt`Copy the install command`} />
          {showcase?.credit ? (
            <a
              href={showcase.credit.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              <T>
                Skills by <Var>{showcase.credit.name}</Var>, MIT licence
              </T>
              <ExternalLinkIcon className="size-3" />
            </a>
          ) : null}
        </section>
        {related.length > 0 ? (
          <section aria-labelledby={`${skill.name}-related`} className="flex flex-col gap-2">
            <h3
              id={`${skill.name}-related`}
              className="text-xs font-medium tracking-wide text-muted-foreground uppercase"
            >
              <T>Works well with</T>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {related.map((other) => (
                <Button
                  key={other.name}
                  variant="outline"
                  size="sm-pill"
                  onClick={() => props.onSelectSkill(other.name)}
                >
                  <span className="font-mono text-xs">{other.name}</span>
                </Button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </article>
  );
}

function SkillDemo(props: { skill: CatalogueSkill }) {
  const gt = useGT();
  const demo = props.skill.showcase?.demo;
  if (!demo) return null;
  const credit = props.skill.showcase?.credit;
  const date = demo.date ? formatDemoDate(demo.date) : null;
  const heading =
    demo.kind === "run"
      ? date
        ? gt`A real run · ${{ date }}`
        : gt`A real run`
      : credit
        ? gt`Examples from ${{ name: credit.name }}`
        : gt`Examples`;
  const story = Boolean(demo.prompt || demo.steps?.length);
  return (
    <section
      aria-label={heading}
      className={cn(
        "grid gap-5 rounded-xl border bg-card/60 p-4",
        story && "xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]",
      )}
    >
      {story ? (
        <div className="flex flex-col gap-3">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {heading}
          </p>
          {demo.prompt ? (
            <div className="rounded-lg border bg-background/60 p-3">
              <p className="mb-1 text-xs text-muted-foreground">
                <T>Asked</T>
              </p>
              <p className="text-sm text-foreground">{demo.prompt}</p>
            </div>
          ) : null}
          <span className="self-start rounded-md bg-primary/12 px-2 py-0.5 text-xs text-primary">
            <T>
              Using skill · <Var>{props.skill.name}</Var>
            </T>
          </span>
          {demo.steps?.length ? (
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
              {demo.steps.map((step) => (
                <li key={step} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                  {step}
                </li>
              ))}
            </ol>
          ) : null}
          {demo.result ? <p className="text-sm text-foreground">{demo.result}</p> : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {story ? <T>Result</T> : heading}
        </p>
        <div
          className={cn(
            "grid items-start gap-2",
            demo.images.length > 1 && "sm:grid-cols-2",
            !story && demo.images.length > 2 && "xl:grid-cols-3",
          )}
        >
          {demo.images.map((image) => (
            <figure
              key={image.url}
              className="relative m-0 overflow-hidden rounded-lg border bg-white"
            >
              <img
                src={image.url}
                alt={`${image.label}: ${props.skill.showcase?.line ?? props.skill.name}`}
                loading="lazy"
                decoding="async"
                className="block w-full"
              />
              {image.label ? (
                <figcaption
                  className={cn(
                    "absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-2xs font-semibold text-white",
                    image.label === "After" ? "bg-primary" : "bg-black/75",
                  )}
                >
                  {image.label}
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
