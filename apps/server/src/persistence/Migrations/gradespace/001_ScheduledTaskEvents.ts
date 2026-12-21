import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

// What an event task has already looked at: a time mark for "opened" events, item keys for the rest.
export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE IF NOT EXISTS scheduled_task_event_cursors (
    task_id TEXT PRIMARY KEY REFERENCES scheduled_tasks(task_id) ON DELETE CASCADE,
    next_at TEXT NOT NULL
  )`;
  yield* sql`CREATE TABLE IF NOT EXISTS scheduled_task_event_seen (
    task_id TEXT NOT NULL REFERENCES scheduled_tasks(task_id) ON DELETE CASCADE,
    item_key TEXT NOT NULL,
    seen_at TEXT NOT NULL,
    PRIMARY KEY (task_id, item_key)
  )`;
});
