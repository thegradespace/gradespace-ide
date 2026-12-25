import * as Schema from "effect/Schema";
import { ThreadIssueKey } from "@t3tools/contracts/issue";

/** The issue a new thread was started from, linked once its first message is delivered. */
export const PendingThreadIssueSchema = Schema.Struct({
  ...ThreadIssueKey.fields,
  url: Schema.String,
  displayKey: Schema.String,
  title: Schema.String,
});
export type PendingThreadIssue = typeof PendingThreadIssueSchema.Type;
