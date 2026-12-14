import {
  AUTO_MODEL_LEVELS,
  type AutoModelInstanceLevels,
  type AutoModelLevel,
  type AutoModelLevelSelection,
  type ProviderInstanceId,
  type UnifiedSettings,
} from "@t3tools/contracts";
import { msg, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { getCustomModelOptionsByInstance } from "../../modelSelection";
import type { ProviderInstanceEntry } from "../../providerInstances";
import type { EMPTY_SERVER_PROVIDERS } from "../../state/server";
import { ProviderModelPicker } from "../chat/ProviderModelPicker";
import { TraitsPicker } from "../chat/TraitsPicker";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { toastManager } from "../ui/toast";
import { useSearchableSetting } from "./settingsSearch";
import {
  SETTINGS_PICKER_TRIGGER_CLASSNAME,
  SettingResetButton,
  SettingsRow,
} from "./settingsLayout";

const LEVEL_TITLES = {
  light: msg("Auto: light"),
  standard: msg("Auto: standard"),
  heavy: msg("Auto: heavy"),
} satisfies Record<AutoModelLevel, unknown>;

const LEVEL_DESCRIPTIONS = {
  light: msg("Short messages with no code or attachments."),
  standard: msg("Everything in between."),
  heavy: msg("Long messages, several attachments, and words like refactor, debug or migrate."),
} satisfies Record<AutoModelLevel, unknown>;

/** The models Auto picks from, per provider. Auto never moves a thread to another provider. */
export function AutoModelSettingsRows({
  environmentId,
  settings,
  entries,
  providers,
  modelDisabledReason,
  onChange,
}: {
  readonly environmentId: string | null;
  readonly settings: UnifiedSettings;
  readonly entries: readonly ProviderInstanceEntry[];
  readonly providers: typeof EMPTY_SERVER_PROVIDERS;
  readonly modelDisabledReason: (instanceId: ProviderInstanceId, model: string) => string | null;
  readonly onChange: (levels: UnifiedSettings["autoModelLevels"]) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const searchableSetting = useSearchableSetting();
  const usable = entries.filter((entry) => entry.enabled);
  const [pickedInstanceId, setPickedInstanceId] = useState<ProviderInstanceId | null>(null);
  const entry =
    usable.find((candidate) => candidate.instanceId === pickedInstanceId) ??
    usable.find((candidate) => settings.autoModelLevels[candidate.instanceId] !== undefined) ??
    usable[0];
  if (!entry) return null;
  const levels: AutoModelInstanceLevels = settings.autoModelLevels[entry.instanceId] ?? {};

  const setLevel = (level: AutoModelLevel, selection: AutoModelLevelSelection | null) => {
    const { [level]: _previous, ...rest } = levels;
    const next = selection === null ? rest : { ...rest, [level]: selection };
    const { [entry.instanceId]: _instance, ...others } = settings.autoModelLevels;
    onChange(Object.keys(next).length === 0 ? others : { ...others, [entry.instanceId]: next });
  };

  return (
    <>
      <SettingsRow
        serverScoped
        settingKeys={["autoModelLevels"]}
        {...searchableSetting("auto-model")}
        title={gt`Auto model`}
        description={gt`Auto picks one of three models for each message from how much work it looks like. Set them here, then pick Auto in the model list.`}
        control={
          usable.length > 1 ? (
            <Select
              value={entry.instanceId}
              onValueChange={(instanceId) => {
                if (instanceId) setPickedInstanceId(instanceId as ProviderInstanceId);
              }}
            >
              <SelectTrigger size="sm" aria-label={gt`Provider for Auto`}>
                <SelectValue>{entry.displayName}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {usable.map((candidate) => (
                  <SelectItem key={candidate.instanceId} value={candidate.instanceId}>
                    {candidate.displayName}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          ) : (
            <span className="text-sm text-muted-foreground">{entry.displayName}</span>
          )
        }
      />
      {AUTO_MODEL_LEVELS.map((level) => {
        const selection = levels[level];
        const shownModel = selection?.model ?? entry.models[0]?.slug ?? "";
        return (
          <SettingsRow
            key={level}
            serverScoped
            title={m(LEVEL_TITLES[level])}
            description={m(LEVEL_DESCRIPTIONS[level])}
            resetAction={
              selection ? (
                <SettingResetButton
                  ariaLabel={gt`Clear the ${{ level: m(LEVEL_TITLES[level]) }} model`}
                  onClick={() => setLevel(level, null)}
                />
              ) : null
            }
            control={
              <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                <ProviderModelPicker
                  environmentId={environmentId as never}
                  activeInstanceId={entry.instanceId}
                  model={shownModel}
                  lockedProvider={null}
                  instanceEntries={[entry]}
                  modelOptionsByInstance={getCustomModelOptionsByInstance(
                    settings,
                    providers,
                    entry.instanceId,
                    shownModel,
                  )}
                  triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
                  triggerAriaLabel={m(LEVEL_TITLES[level])}
                  {...(selection
                    ? {}
                    : { triggerLabel: gt({ context: "no model chosen for this level" })`Not set` })}
                  getModelDisabledReason={modelDisabledReason}
                  onInstanceModelChange={(instanceId, model) => {
                    const reason = modelDisabledReason(instanceId, model);
                    if (reason || instanceId !== entry.instanceId) {
                      if (reason) {
                        toastManager.add({
                          type: "error",
                          title: gt`Auto model not saved`,
                          description: reason,
                        });
                      }
                      return;
                    }
                    setLevel(level, { model });
                  }}
                />
                {selection ? (
                  <TraitsPicker
                    provider={entry.driverKind}
                    models={entry.models}
                    model={selection.model}
                    modelOptions={selection.options ?? []}
                    allowPromptInjectedEffort={false}
                    triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
                    onModelOptionsChange={(options) =>
                      setLevel(level, {
                        model: selection.model,
                        ...(options && options.length > 0 ? { options: [...options] } : {}),
                      })
                    }
                  />
                ) : null}
              </div>
            }
          />
        );
      })}
    </>
  );
}
