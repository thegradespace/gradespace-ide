import { useAtomValue } from "@effect/atom-react";
import type { TeamMember } from "@t3tools/client-runtime/team";
import { msg } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { environmentThreadDetails } from "../../state/threads.ts";
import { useTheme } from "../../ui/theme.ts";
import { ChildApproval } from "../thread/ChildThreadApprovals.tsx";

/** The agent's open approvals, answered in place. Reads the thread only while it is shown. */
export function TeamApprovals(props: { readonly member: TeamMember }) {
  const m = useMessages();
  const theme = useTheme();
  const { ref, title } = props.member;
  const approvals =
    useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref))?.approvals ?? [];
  if (approvals.length === 0) {
    return (
      <Text fontSize={14} color={theme.muted}>
        {m(msg("Loading the request…"))}
      </Text>
    );
  }
  return (
    <View layout={{ gap: 10, alignSelf: "stretch" }}>
      {approvals.map((approval) => (
        <ChildApproval key={approval.requestId} entry={{ thread: ref, title, approval }} />
      ))}
    </View>
  );
}
