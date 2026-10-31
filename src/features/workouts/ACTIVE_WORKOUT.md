# Active workout foundation — TASK 26.1

This layer executes saved templates without adding Active Workout screens, rewards,
notifications, cloud sync or new dependencies. Catalog IDs, names, filters and artwork
are unchanged. Importing native composition does not start/restore a workout or
schedule a timer; a future feature entry point explicitly calls `activeWorkout.restore()`.

## Entry points

- `domain/workoutExecution.ts`: validated commands, immutable execution operations,
  legacy adoption and `nextWorkoutSet` in exercise/slot order.
- `domain/restTimer.ts`: pure timestamp-based start, remaining/view, pause, resume,
  skip. There is no interval, timeout, native background task or AppState subscription.
- `application/WorkoutService.ts`: atomic starts, resume and command execution using
  the existing shared transaction queue/revision-checked repository.
- `application/ActiveWorkoutController.ts`: observable application state, synchronous
  busy guard, retained pending writes and cancellation confirmation requests.
- `src/application/workouts/workouts.ts`: exports the native `activeWorkout`
  controller composed with the existing AsyncStorage service, clock and UUID source.

The pure public API is exported from the feature index; native composition is separate.

## Lifecycle and one active session

`startActiveWorkout(templateId, requestId)` starts only from a saved, nonempty
template. The caller generates **one UUID per deliberate start intent** and reuses
it for retries/double taps. It is also the session ID. Replaying it returns the
same session, including completed/cancelled history, without another write. Reusing
it for a different template conflicts. A different start request while any session
is in progress returns `conflict / activeSession`; it never cancels/replaces that session.
The older `startSession` and `saveSession` entry points enforce the same single-active
creation guard. Concurrent services use the same per-store mutation queue.

`resumeActiveWorkout()` returns the only in-progress session or `null`. After an app
restart, a new controller's `restore()` reloads this durable snapshot, including
result values, skip status, planned/extra slots, rest settings and timer. Reopening
does not create a replacement session or reset a running deadline.

```text
inProgress ── all slots completed/skipped + at least one actual result ──> completed
     └────── explicit cancellation confirmation ──────────────────────> cancelled
```

Completion does not invent results or silently mark pending slots skipped. Cancel
preserves every recorded result, skipped slot and unresolved target in history.
Terminal sessions are immutable; replay of the same finish/cancel is a no-op.
Timer state is stopped/expired on either terminal transition.

Controller cancellation is two-step: `requestCancellation()` returns a stable token
and reviewed session; dismissing it writes nothing. `confirmCancellation(token.id)`
requires the current token and persists a confirmed cancel command. A concurrent
recorded result makes the reviewed snapshot stale and conflicts instead of cancelling
over newer data. Direct managed-session cancellation through the old `cancelSession`
API is rejected; direct command callers must supply `confirmed: true` explicitly.

## Planned slots and results

The original `WorkoutSessionExercise.plannedSets` and actual `sets` stay separate.
An optional `WorkoutSession.execution` extension contains:

```ts
{
  schemaVersion: 1,
  restDuration: 90000, // integer milliseconds
  timer: null,        // or one RestTimer snapshot
  exercises: [{
    exerciseInstanceId: 'session-row-uuid',
    sets: [{
      id: 'planned-set-uuid', order: 0, source: 'planned',
      status: 'completed', resultSetId: 'actual-set-uuid'
    }]
  }]
}
```

Each planned slot retains its snapshotted planned-set ID. Extra slots receive a
fresh reserved UUID and are appended in order; their eventual actual set uses that
same UUID. Actual sets otherwise keep distinct IDs from planned sets, with explicit
slot→result links. Validation rejects duplicate slots, stolen reserved IDs, lost
result links, forged timer references and mismatched exercise order. Actual set
arrays preserve recording order; slots preserve planned/display order. No lookup
by mutable exercise name is used.

Commands:

- `completeSet`: exercise-instance ID, slot ID, measurements and a fresh result ID
  for a planned slot. A completed timestamp is supplied by the captured action time.
  Replaying the same slot/measurements returns the first durable result and does
  not create another set or restart rest. Different values require `editResult`.
- `editResult`: full replacement measurements, preserving actual ID/order and
  original completion timestamp. Omit weight to clear it. Rest is unchanged.
- `skipSet`: pending→skipped with timestamp. No fake zero result or rest timer is
  created. A recorded result cannot be removed by skipping. Duplicate skip is a no-op.
- `addExtraSet`: reserve a UUID once, then record or skip it. Replaying the same
  extra ID does not append another slot.
- `reorderExercises`: exact permutation of session exercise-instance IDs; result,
  plan and slot identities are retained. `nextWorkoutSet` finds the first pending
  slot in this order; individual completion may be out of order.
- `configureRest`, `pauseRest`, `resumeRest`, `skipRest`, `complete`, confirmed `cancel`.

Measurements use the unchanged tracking snapshots and metric contract: repetitions
are nonnegative safe integers, weight is integer grams, duration is milliseconds,
distance is millimeters. Use the existing exact decimal converters before dispatch.
Weight is optional, including `weightReps`; explicit zero differs from omission.
Rep modes require reps. Duration mode requires time or distance (or both), with
optional carry load. Negative/fractional stored units, null, NaN, unknown fields,
incompatible measurements and invalid timestamps are rejected.

Editing/deleting a template or later removing/changing its catalog entry cannot
change an existing session's plan, tracking contract or actual results. Generic
snapshot updates cannot strip execution metadata/results from a managed session;
use the active command API.

## Rest timer

Rest defaults to 90000ms per session, configurable from 0 through 86400000ms (24h).
Zero disables automatic rest after future completed sets. Changing the setting
does not alter an already running timer; that timer retains its duration snapshot.

A successful completed-set command atomically persists both result and new timer
in the **same repository commit**. Timer ID references that actual result. Only
one timer field exists; completing another set replaces the previous timer.
Editing/replaying a result does not replace its timer. Pause/resume/skip commands
must reference the current timer ID, preventing stale controls from changing a
newer timer.

A running timer stores `startedAt`, `updatedAt`, duration and `endsAt`; remaining
is `max(0, endsAt - now)`. A paused timer stores remaining milliseconds and no
deadline. Resume creates a deadline from the saved remainder plus resume time.
Paused background time does not consume rest. Running background/restart time
does; no ticking counter or process lifetime is involved. Natural expiry is derived
as `finished` by `restTimerView` without a storage write. Skip/finish/cancel persist
an explicit terminal timer status when appropriate.

Future UI should read `controller.timer()` with its render clock and on foreground;
it may schedule a display-only refresh, but must not write every tick or create
parallel countdowns. This foundation sends no notifications.

## Persistence, failures and recovery

The existing schema-v1 envelope, metric units and two-slot/atomic-head protocol are
reused. Execution has its own explicit version 1 inside the optional session
extension. Old records without it remain readable. Unknown execution versions return
`unsupportedSchema`; malformed links/order/timers return corruption errors on load.
Raw storage is never reseeded, partially salvaged or automatically rolled back.
An older app that does not understand this extension will reject it; downgrade
migration is not provided.

`executeActiveWorkout(previous, command, at)` detaches input before queueing and
compares the complete reviewed snapshot inside the transaction. Only no-op replays
that already match durable state bypass a stale-snapshot conflict. Otherwise a
stale editor cannot overwrite newer results, plans, skips or rest state.

The controller captures an action's original timestamp and validated payload. Invalid
input is rejected before creating a pending write. A failed write leaves the last
acknowledged session visible and retains the exact unconfirmed command in memory.
`retryPending()` reuses it, including completion time and result ID; it never
regenerates a result or extends rest just because a write was retried later.
Normal restore/other writes are blocked while a pending command needs resolution.
`discardPending(true)` explicitly abandons **only an unconfirmed action**, after
which restore may load the latest durable state. Confirmed results stay intact.

`writeUncertain` blocks the controller and underlying shared AsyncStorage port.
Retry/discard cannot clear that guard. Restart the app, restore durable state and
inspect the session/history before deciding whether to repeat an action: the write
may already have committed. Re-wrapping the cached native port in the same process
is not recovery. Successful results are acknowledged only by the existing verified
commit protocol. Controller subscriber errors cannot invalidate a committed result.

Legacy adoption is explicit through resume/start replay: existing actual results
have no planned-set provenance, so they are preserved as completed extra slots;
all old planned slots remain pending. No relationship is guessed. Up to 200 planned
plus 200 legacy/extra slots are retained per exercise; actual results retain the
existing 200-set cap. If multiple legacy sessions are active, resume returns
`conflict / multipleActiveSessions` and writes nothing. The caller must explicitly
inspect/cancel the extra legacy attempts through existing APIs; none is chosen or
deleted automatically.

## Usage sketch

```ts
await activeWorkout.restore(); // feature/app entry point after restart
const request = activeWorkout.createStartRequest(templateId);
await activeWorkout.start(request); // reuse request for retries of this intent

await activeWorkout.dispatch({
  type: 'completeSet', exerciseInstanceId, slotId,
  resultId: newResultUuid,
  measurements: { reps: 8 }, // no fictitious weight required
});

const remaining = activeWorkout.timer(); // read-only, timestamp-based projection
const confirmation = activeWorkout.requestCancellation();
// Show a confirmation in future UI, then on explicit user approval:
if (confirmation.ok) await activeWorkout.confirmCancellation(confirmation.value.id);
```

Every service/controller mutation returns `WorkoutResult`; callers must inspect
the discriminant and preserve their raw form on failure. The controller snapshot
contains the failure code/path, busy/blocked state and pending action separately.

## Known limitations and validation

- TASK 26.2 adds the [Active Workout UI](ACTIVE_WORKOUT_UI.md), launch/resume,
  forms and one foreground display clock. Notifications, rest sound, rewards,
  cloud sync and recovery/export tools remain deferred.
- Restore is an explicit application/feature startup API; import alone has no IO.
- Whole-snapshot storage and single-JS-runtime serialization retain the existing
  capacity/cross-process limitations. No cloud/native multi-writer CAS is introduced.
- Timestamps assume a reliable device wall clock. Backwards time relative to a
  saved action/timer returns `invalidTimestamp`; manual clock changes cannot be
  distinguished from elapsed background time across restart.
- Pending **unacknowledged** actions live in memory. If storage is unavailable and
  the process terminates, durable state must be rechecked and uncommitted input
  may need re-entry. The API never reports that failed/uncertain data was saved.
- No undo/reopen for resolved skipped slots or terminal sessions yet. Extra sets
  allow additional work without altering historical planned targets.

`npm run test:active-workout` uses the real domain, service and key-value adapter
with injected clocks/IDs and fault injection. It covers lifecycle, single-active
concurrency, restart, metric result recording/editing, skips/extras/order, timer
pause/resume/background expiry, legacy adoption, corruption/future schema, conflicts,
confirmation, ordinary/ambiguous writes, pending retry and duplicate controls.

TASK 26.2 adds optional session name/cancellation-time snapshots and explicitly
confirmed `complete / skipPending: true` for atomic partial completion. The default
complete command continues to require all slots resolved. See the UI contract.
