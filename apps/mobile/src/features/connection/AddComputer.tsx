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
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ComputerPairingAction } from "@t3tools/contracts/computerPairing";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { Sheet } from "../../components/ui/Sheet";
import { useEnvironmentServerConfig } from "../../state/entities";
import { peerLinkEnvironment } from "../../state/peerLinks";
import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsSection } from "../settings/components/SettingsSection";
import { SettingsSwitchRow } from "../settings/components/SettingsSwitchRow";

interface Props {
  readonly environmentId: EnvironmentId;
  readonly environmentLabel: string;
}

export function AddComputerAction(props: Props) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const config = useEnvironmentServerConfig(props.environmentId);
  const canAdd = useAtomValue(
    peerLinkEnvironment.addComputerStep.permissionAtom(props.environmentId),
  );
  // A dropped connection hides what the computer offers, but must not close a pairing under way.
  if (!open && (!canAdd || !offersAddComputer(config))) return null;
  return (
    <View className="mt-3">
      <Button
        label={gt`Add a computer to ${{ environment: props.environmentLabel }}…`}
        onPress={() => setOpen(true)}
        fullWidth
      />
      {open ? <AddComputerSheet {...props} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

function AddComputerSheet({
  environmentId,
  environmentLabel,
  onClose,
}: Props & { readonly onClose: () => void }) {
  const gt = useGT();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const view = useEnvironmentQuery(peerLinkEnvironment.addComputer({ environmentId, input: {} }));
  const step = useAtomCommand(peerLinkEnvironment.addComputerStep, { label: "add a computer" });
  const [choices, setChoices] = useState(DEFAULT_PAIRING_CHOICES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: ComputerPairingAction) => {
    setBusy(true);
    setError(null);
    const result = await step({ environmentId, input: action });
    setBusy(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      setError(errorDisplayMessage(squashAtomCommandFailure(result), m));
    }
  };
  const close = () => {
    const leaving = actionOnLeaving(view.data);
    if (leaving !== null) void run(leaving);
    onClose();
  };
  const screen =
    view.data === null
      ? null
      : pairingScreen(view.data, { environmentId, label: environmentLabel }, choices, m);
  const problem = error ?? view.error;
  return (
    <Sheet title={gt`Add a computer`} onClose={close}>
      <ScrollView
        nestedScrollEnabled
        className="flex-1 bg-sheet-solid"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-5 p-5"
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
      >
        {screen === null ? (
          view.error === null ? (
            <AppActivityIndicator colorClassName="accent-foreground-muted" />
          ) : null
        ) : (
          <>
            <View className="gap-2">
              <Text accessibilityRole="header" className="text-xl font-t3-bold text-foreground">
                {screen.title}
              </Text>
              {screen.lines.map((line) => (
                <Text
                  key={line}
                  className={
                    screen.problem
                      ? "text-base text-danger-foreground"
                      : "text-base text-foreground-muted"
                  }
                >
                  {line}
                </Text>
              ))}
            </View>
            {screen.code === null ? null : (
              <View className="items-center gap-2 rounded-3xl bg-grouped-card px-4 py-6">
                <Text selectable className="text-3xl font-t3-bold text-foreground">
                  {screen.code.value}
                </Text>
                <Text className="text-center text-sm text-foreground-muted">
                  {screen.code.caption}
                </Text>
              </View>
            )}
            {screen.choices === null ? null : (
              <>
                <Text className="text-base text-foreground">{screen.choices.direction}</Text>
                {screen.choices.bothWays === null ? null : (
                  <SettingsSection>
                    <SettingsSwitchRow
                      label={screen.choices.bothWays.title}
                      subtitle={screen.choices.bothWays.description}
                      value={choices.bothWays}
                      disabled={busy}
                      onValueChange={(bothWays) => setChoices({ ...choices, bothWays })}
                    />
                  </SettingsSection>
                )}
                <SettingsSection title={screen.choices.accessTitle}>
                  {PAIRING_ACCESS_CHOICES.map(({ access, label, description }, index) => (
                    <ListChoiceRow
                      key={access}
                      label={m(label)}
                      description={m(description)}
                      selected={access === choices.access}
                      separated={index > 0}
                      disabled={busy}
                      onPress={() => setChoices({ ...choices, access })}
                    />
                  ))}
                </SettingsSection>
              </>
            )}
            {screen.waiting === null ? null : (
              <View accessibilityLiveRegion="polite" className="flex-row items-center gap-3">
                <AppActivityIndicator colorClassName="accent-foreground-muted" />
                <Text className="min-w-0 flex-1 text-sm text-foreground-muted">
                  {screen.waiting}
                </Text>
              </View>
            )}
            {screen.note === null ? null : (
              <Text className="text-sm text-foreground-muted">{screen.note}</Text>
            )}
          </>
        )}
        {problem === null ? null : (
          <Text accessibilityLiveRegion="polite" className="text-sm text-danger-foreground">
            {problem}
          </Text>
        )}
        {screen?.buttons.map(({ label, tone, action }) => (
          <Button
            key={label}
            label={label}
            tone={tone}
            disabled={busy}
            fullWidth
            onPress={() => {
              if (view.data?.state.stage === "added") close();
              else void run(action);
            }}
          />
        ))}
      </ScrollView>
    </Sheet>
  );
}
