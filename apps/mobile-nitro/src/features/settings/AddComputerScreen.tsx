import { useAtomValue } from "@effect/atom-react";
import {
  actionOnLeaving,
  DEFAULT_PAIRING_CHOICES,
  offersAddComputer,
  PAIRING_ACCESS_CHOICES,
  pairingScreen,
} from "@t3tools/client-runtime/computer-pairing";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ComputerPairingAction } from "@t3tools/contracts/computerPairing";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { msg } from "gt-i18n";
import { useNavigation, useRoute } from "nitro-ui-navigation";
import { Text, View } from "nitro-ui-renderer";
import { useEffect, useEffectEvent, useState } from "react";

import { m as mNow, useMessages } from "../../i18n/messages.ts";
import type { SettingsRoutes } from "../../routes.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { peerLinkEnvironment } from "../../state/peerLinks.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { ActivityIndicator } from "../../ui/ActivityIndicator.tsx";
import { Button } from "../../ui/Button.tsx";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ChoiceRow, Note, SettingsPage, ToggleRow } from "./controls.tsx";

function useOffersAddComputer(environmentId: EnvironmentId): boolean {
  const canAdd = useAtomValue(peerLinkEnvironment.addComputerStep.permissionAtom(environmentId));
  const config = useAtomValue(
    environmentPresentations.presentationAtom(environmentId),
  )?.serverConfig;
  return canAdd && offersAddComputer(config);
}

export function AddComputerRow(props: {
  readonly environmentId: EnvironmentId;
  readonly onPress: () => void;
}) {
  const m = useMessages();
  if (!useOffersAddComputer(props.environmentId)) return null;
  return (
    <GroupedRow
      icon="desktopcomputer"
      title={m(msg("Add a computer"))}
      subtitle={m(msg("Let agents on one computer work on another"))}
      chevron
      onPress={props.onPress}
    />
  );
}

/** The same action where several environments are listed, so it names the one it is for. */
export function AddComputerCard(props: {
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string;
  readonly onPress: () => void;
}) {
  const m = useMessages();
  if (!useOffersAddComputer(props.environmentId)) return null;
  return (
    <GroupedSection>
      <GroupedRow
        icon="desktopcomputer"
        title={m(msg`Add a computer to ${{ environment: props.environmentLabel }}…`)}
        chevron
        onPress={props.onPress}
      />
    </GroupedSection>
  );
}

export function AddComputerScreen() {
  const theme = useTheme();
  const m = useMessages();
  const navigation = useNavigation();
  const { environmentId } = useRoute().params as SettingsRoutes["AddComputer"];
  const label = useAtomValue(environmentPresentations.presentationAtom(environmentId))?.entry.target
    .label;
  const result = useAtomValue(peerLinkEnvironment.addComputer({ environmentId, input: {} }));
  const view = AsyncResult.getOrElse(result, () => null);
  const [choices, setChoices] = useState(DEFAULT_PAIRING_CHOICES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = (action: ComputerPairingAction) =>
    runAtomCommand(appAtomRegistry, peerLinkEnvironment.addComputerStep, {
      environmentId,
      input: action,
    });
  const run = async (action: ComputerPairingAction) => {
    setBusy(true);
    setError(null);
    const sent = await send(action);
    setBusy(false);
    if (sent._tag === "Failure" && !isAtomCommandInterrupted(sent)) {
      setError(errorDisplayMessage(squashAtomCommandFailure(sent), mNow));
    }
  };
  const leave = useEffectEvent(() => {
    const leaving = actionOnLeaving(view);
    if (leaving !== null) void send(leaving);
  });
  // The back gesture has no handler of its own; the screen going away is the only signal.
  useEffect(() => () => leave(), []);

  const screen =
    view === null
      ? null
      : pairingScreen(view, { environmentId, label: label ?? m(msg("this computer")) }, choices, m);
  const problem =
    error ??
    (AsyncResult.isFailure(result) ? m(msg("This computer did not answer. Try again.")) : null);

  return (
    <SettingsPage>
      {screen === null ? (
        problem === null ? (
          <ActivityIndicator />
        ) : null
      ) : (
        <View layout={{ gap: 20 }}>
          <View layout={{ gap: 8, paddingLeft: 4, paddingRight: 4 }}>
            <Text fontSize={20} fontWeight="bold" color={theme.foreground} numberOfLines={0}>
              {screen.title}
            </Text>
            {screen.lines.map((line) => (
              <Text
                key={line}
                fontSize={16}
                color={screen.problem ? theme.danger : theme.secondary}
                numberOfLines={0}
              >
                {line}
              </Text>
            ))}
          </View>
          {screen.code === null ? null : (
            <View
              layout={{ alignItems: "center", gap: 8, padding: 24 }}
              style={{ background: theme.groupedCard, cornerRadius: 24 }}
            >
              <Text fontSize={30} fontWeight="bold" color={theme.foreground}>
                {screen.code.value}
              </Text>
              <Text fontSize={14} color={theme.secondary} numberOfLines={0}>
                {screen.code.caption}
              </Text>
            </View>
          )}
          {screen.choices === null ? null : (
            <>
              <Note>{screen.choices.direction}</Note>
              {screen.choices.bothWays === null ? null : (
                <GroupedSection>
                  <ToggleRow
                    title={screen.choices.bothWays.title}
                    description={screen.choices.bothWays.description}
                    value={choices.bothWays}
                    disabled={busy}
                    onChange={(bothWays) => setChoices({ ...choices, bothWays })}
                  />
                </GroupedSection>
              )}
              <GroupedSection title={screen.choices.accessTitle}>
                {PAIRING_ACCESS_CHOICES.map((choice) => (
                  <ChoiceRow
                    key={choice.access}
                    title={m(choice.label)}
                    description={m(choice.description)}
                    selected={choice.access === choices.access}
                    disabled={busy}
                    onPress={() => setChoices({ ...choices, access: choice.access })}
                  />
                ))}
              </GroupedSection>
            </>
          )}
          {screen.waiting === null ? null : (
            <View layout={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <ActivityIndicator />
              <Text
                fontSize={14}
                color={theme.secondary}
                numberOfLines={0}
                layout={{ flexGrow: 1, flexShrink: 1 }}
              >
                {screen.waiting}
              </Text>
            </View>
          )}
          {screen.note === null ? null : <Note>{screen.note}</Note>}
        </View>
      )}
      {problem === null ? null : <Note tone="danger">{problem}</Note>}
      {screen === null ? null : (
        <View layout={{ gap: 12 }}>
          {screen.buttons.map(({ label: name, tone, action }) => (
            <Button
              key={name}
              label={name}
              tone={tone}
              disabled={busy}
              fullWidth
              onPress={() => {
                // Leaving the screen closes a finished one.
                if (view?.state.stage === "added") navigation.goBack();
                else void run(action);
              }}
            />
          ))}
        </View>
      )}
    </SettingsPage>
  );
}
