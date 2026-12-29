# Active Workout UI — TASK 26.2 / 26.3

The Workouts tab starts saved templates and offers to resume an existing active
session. `/active-workout` shows the frozen workout name, elapsed time, artwork,
ordered exercises, planned targets and recorded/skipped/extra sets. Exercise
metadata and artwork continue to come from the existing catalog/registry.

## Application integration

`ActiveWorkoutUIController` adapts the existing execution controller for forms,
selection, confirmation, validation and retries. The optional draft repository
stores raw strings separately from acknowledged
session values. `activeWorkoutPresentation` converts comma/point input to integer
grams, milliseconds and millimeters through the domain converters. Weight is
optional; repetitions are integers; duration tracking accepts time or distance.
All validation errors remain explicit. Detailed service errors remain in snapshots.
Focused set inputs scroll above the keyboard after it opens and when focus moves
between fields, accounting for the header and bottom safe area. Rest settings use
their own modal scroll view. The active screen has no persistent bottom footer.

`ActiveWorkoutRuntime` is mounted once at the root. It automatically restores the
active session at startup and owns one display tick while foregrounded and active.
AppState foregrounding refreshes the display immediately. Timer deadlines and
recorded values are durable; display ticks never write storage. Rest configuration
changes future timers, leaving an existing timer unchanged. No notifications.

New sessions persist an optional, validated `name` snapshot. Existing unnamed
sessions use the template title if available, otherwise “Тренировка”. Canonical
exercise IDs/tracking snapshots remain independent of display names. New cancelled
sessions persist optional `cancelledAt`; old sessions remain readable. These are
additive schema-v1 fields, not a destructive migration. A future incompatible
change still requires an explicit schema migration.

## Compact workout presentation — TASK 26.3

The upper navigation header has a labelled, minimum 44 pt Finish action that stays
available when sets scroll. A numeric keyboard temporarily replaces it with Done.
Finish retains the existing busy/pending/blocked/dirty/empty guards and explicit
confirmation. The compact content header preserves the frozen name, elapsed time,
exercise count and progress; unsaved input has an explicit caption. No bottom
finish footer or reserved footer area remains.

Exercise cards combine their position and recorded-set count into one metadata
line, with smaller local padding and gaps. Artwork and labels remain untruncated;
inputs and actions retain at least 44 pt touch targets. No shared theme or other
feature layout changes are required.

A subtle 3 pt rest bar shows remaining / original timer duration using the existing
foreground display tick. Pause freezes it; resume uses the persisted deadline;
skip, expiry and zero-duration timers hide it. Changing the next-rest preference
does not change the current bar's denominator. It has a labelled accessibility
progress value and uses no animation library or additional scheduler.

Screen readers get the name and position of each exercise, the recorded and
skipped set counts, and the exercise and set number for set actions. The elapsed
and rest clocks expose time in hours, minutes and seconds without a live
announcement on every tick. On iOS, a rejected set announces field errors after
the record action. Invalid fields also expose their errors when focused. The
set and rest settings inputs expose a Done action for the keyboard.

Clock labels use explicit Russian unit endings so Hermes and browser runtimes
produce the same hours, minutes and seconds. Progress and rest expose numeric
ranges and spoken values through the shared ARIA properties. Native keyboard
scrolling runs on the mobile platforms when a set field receives focus.

Terminal summaries emphasize frozen duration, then completed exercises and
recorded sets, with skipped-set context below. Volume is intentionally omitted;
no absent weight is interpreted as zero or body mass.

## Recording and lifecycle

Pending targets are prefilled. Completion records the actual metrics and starts
rest atomically. Editing a result retains its completion timestamp and current
rest timer. Skip records no fabricated actual result. Extra sets reserve durable
identities. Only the selected exercise expands; resolving the current exercise
prioritizes the next pending one. Every action is guarded against repeated taps.

Finish requires at least one result and no dirty inputs. The confirmation states
how many pending sets will be marked skipped. `complete / skipPending: true`
resolves those slots and finishes in one repository commit. The default domain
completion still rejects pending sets. Cancel uses the foundation confirmation
token, explains the loss of unrecorded input, and preserves actual results in
cancelled history. Summary counts exclude skipped sets and freeze duration at
completedAt/cancelledAt. Historical cancelled sessions without a cancellation time
cannot provide a precise duration; no time is invented for those records.

## Recovery and errors

Acknowledged results and rest state restore after restart. A visible resume action
remains in the Workouts tab. Leaving with edits prompts for confirmation. Back
navigation never cancels a workout.

The app writes changed fields to one local key per mode,
`@chebufit/workout-draft/{mode}/v1`. Writes run in order and skip superseded
requests. The last acknowledged draft can survive process termination. Abrupt
termination during a write can lose the latest keystroke. A storage failure
shows a warning and leaves the normal recording command available.

Recovery reads the committed session first. Drafts match its ID, start time,
slot, result ID and baseline values. Only editable fields can change. Edits
reopen in edit mode and the first exercise with a draft expands. No timer,
history or wallet data comes from the draft. Corrupt drafts leave committed
results usable and block further draft writes for the current process.
Recording or resetting a set clears its draft while retaining unrelated edits.
Skipping requires a clean set. Finish rechecks for changes on confirmation.
Confirmed cancellation discards drafts for that workout.

Ordinary failed writes retain their immutable pending payload, original IDs/time
and raw form. Retry uses that exact intent. Revision conflicts require explicit
reload; its confirmation explains discarding only unacknowledged input/actions.
A `writeUncertain` result blocks further writes and reload/discard, retaining the
visible form and showing restart instructions. Restart reads durable state before
any new decision. Corruption/future schemas do not reset or seed storage.

## Validation and limits

`test:active-workout-ui` covers start/resume races, form precision/optional weights,
edit/reset, ordering/skips/extras, confirmations, atomic partial finish, cancellation,
startup/background clocks, retry/conflict/uncertain failures and duplicate actions.
The foundation and all existing suites remain required. Native iPhone Duo QA uses
the actual Expo UI, native keyboard and screenshots; inspector callbacks drive
controls. Screenshots/contact sheets live in ignored `.artifacts/`.

There is no reopen/undo for terminal or skipped sets, notification/sound,
Watch integration or cloud sync. History and reward delivery are documented
separately.
Storage retains the existing single-JS-
runtime serialization and whole-snapshot capacity limits. The device wall clock
must be reliable; backwards clock errors are surfaced, not silently corrected.

## Completion reward composition — 6 November 2026

The active route supplies optional completion feedback from application composition.
The workout feature never imports wallet adapters or computes reward amounts.
The same feedback is supplied to the workout-list route so a wallet failure remains
retryable after leaving the result summary. The existing global toast/celebration
surface presents confirmed credits. Pending rewards are restored automatically
on launch and foreground. See `ARCHITECTURE.md` for the atomic completion fact,
day caps and replay-safe wallet acknowledgement.
