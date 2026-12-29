# Workout domain and local persistence — TASK 24

The foundation supports user-created workout programs and independently persisted
sessions. It adds no editor/logger screens, cloud sync, workout rewards or economy
events. The built-in exercise catalog and its 60 artwork bindings are unchanged.

## Boundaries and entry points

- `domain/workout.ts`: readonly models, branded metric integers, exact decimal
  conversion, bounded structural validation and detached/deeply frozen values.
- `domain/workoutOperations.ts`: synchronous pure operations. IDs and timestamps
  are explicit inputs; these functions never generate randomness, read a clock,
  access storage or change their arguments.
- `application/WorkoutRepository.ts`: schema-v1 envelope, validation and the narrow
  repository contract. Loading history does not consult the mutable catalog.
- `application/WorkoutService.ts`: template/session persistence, optimistic editor
  conflict checks, deterministic listing, shared per-key mutation queue and
  post-commit subscriptions. No React or native SDK dependency.
- `infrastructure/workouts/KeyValueWorkoutRepository.ts`: JSON/AsyncStorage adapter,
  revision checks and recoverable two-slot commit protocol.
- `src/application/workouts/workouts.ts`: existing AsyncStorage/Expo UUID
  composition conventions, separate `real` and `developmentDemo` keys. Merely
  importing the service does not load, seed or reset storage.

The feature's `index.ts` exports the platform-independent public contract. Native
composition is imported separately when a future UI needs it.

## Models and stable identity

`WorkoutTemplate`: `id`, `name`, optional `description`, ordered `exercises`,
`createdAt`, `updatedAt`.

`WorkoutTemplateExercise`: instance `id`, canonical `exerciseId`, `order`, ordered
`plannedSets`, optional `notes`. The same exercise can occur more than once with
different instance IDs.

`PlannedSet`: `id`, `order`, optional `targetReps`, `targetWeight`, `targetDuration`,
`targetDistance`. Empty planned targets are valid drafts, never completed results.

`WorkoutSession`: `id`, optional provenance-only `templateId`, `startedAt`, optional
`completedAt`, `status`, ordered `exercises`.

`WorkoutSessionExercise`: instance `id`, canonical `exerciseId`, `order`, ordered
actual `sets`, optional `notes`, plus a frozen `trackingType` and `plannedSets`
snapshot. These two extra snapshot fields preserve the original plan and tracking
contract without duplicating mutable exercise names, equipment, artwork or muscle
metadata. Starting a session never copies target measurements into actual sets.

TASK 26.1 adds an optional versioned `WorkoutSession.execution` extension for planned
and extra slot states, result links and one rest-timer snapshot. The original actual
set array remains the authoritative measurement history. See
[Active workout foundation](ACTIVE_WORKOUT.md) for commands, single-active guards,
idempotent starts, legacy adoption and recovery. No catalog metadata is changed.

`CompletedSet`: `id`, `order`, optional `reps`, `weight`, `duration`, `distance`,
`completedAt`. Required measurements depend on the exercise's snapshotted tracking
mode, not the translated display name.

Canonical `exerciseId` means the existing machine-readable ExerciseId, such as
`barbell-overhead-press`, which is permanently allocated to EX-017. EX numbers are
public catalog references, not replacement slugs. New template/session exercises
must resolve to their exact canonical ID; aliases and translated names are rejected.
The existing EX-001–EX-060 allocation remains untouched.

Native composition generates UUID v4 root and session-exercise IDs. Domain callers
supply IDs for pure operations. Root IDs are unique across templates, sessions and
deleted-template tombstones. Nested exercise/set IDs are unique within their owning
aggregate, including its planned snapshots. A session copies planned-set IDs as
provenance within its own snapshot; actual sets use their own IDs. Reordering never
regenerates any ID. Deleted template IDs cannot be reused.

## Units, validation and optional weight

| Model fields | Stored value | Conversion boundary |
|---|---|---|
| `targetReps`, `reps` | Nonnegative safe integer repetitions | Integer only |
| `targetWeight`, `weight` | `WeightGrams`, integer grams | `weightFromKilograms('62.125')` → 62125 |
| `targetDuration`, `duration` | `DurationMilliseconds`, integer milliseconds | `durationFromSeconds('30.25')` → 30250 |
| `targetDistance`, `distance` | `DistanceMillimeters`, integer millimeters | `distanceFromMeters('40.5')` → 40500 |

The corresponding `*ToKilograms`, `*ToSeconds`, `*ToMeters` helpers return exact
decimal strings. Input uses a dot decimal with at most three fractional digits;
there is no floating-point multiplication or rounding. Negative values, negative
zero, fractional stored units, NaN, infinity, exponents and unsafe integers fail.
Zero is a valid explicitly recorded value, distinct from an omitted value.

**TASK 23.3 optional-weight boundary is resolved at the domain/storage level:**
weight is optional even for `weightReps`, including EX-058. Reps with no weight
persist with the weight property absent; no zero/default/fictitious load is inserted.
`null` is not a valid measurement: clear an optional field with `undefined` through
an update, which canonical validation omits from JSON. The future logger must keep
an empty weight input absent rather than converting it to zero.

- `reps` / `weightReps`: actual sets require `reps`; weight is optional. Duration
  and distance are not accepted for those modes.
- `duration`: actual sets require duration or distance, or both. Optional carry
  weight is supported; reps are not accepted. This uses the existing duration
  metadata for Farmer's Walk without adding a fourth catalog tracking type.
- Planned targets may all be absent. Rep-tracked plans cannot use duration/distance
  targets; duration-tracked plans cannot use rep targets.
- Timestamps are canonical real UTC ISO instants with milliseconds, such as
  `2026-10-27T10:00:00.000Z`. Updated templates cannot predate creation/previous
  updates. Set timestamps cannot predate session start or exceed session completion.
- Names are trimmed nonempty text up to 120 characters; descriptions/notes up to
  2000. TASK 25.1 permits LF paragraphs only in template descriptions; names and
  exercise notes remain single-line. Other control characters are rejected. IDs use 1–128 ASCII letters, digits,
  underscores or hyphens. Optional text is omitted, rather than stored as blank.
- Ordered arrays must have contiguous zero-based `order` matching their position.
  Corrupt order is rejected, never silently sorted. Operations explicitly compact
  orders after removal and verify exact permutations when reordering.
- Per-envelope limits: 1000 templates, 10000 sessions; per aggregate 200 exercises,
  per exercise 200 planned/actual sets. Exceeding a limit returns an error; no
  automatic truncation, retention deletion or partial salvage occurs.
- Unknown v1 properties are rejected rather than silently stripped. Unsupported
  schema versions remain untouched.

## Pure operations and persistence API

Template operations: `createWorkoutTemplate`, `renameWorkoutTemplate`,
`addTemplateExercise`, `removeTemplateExercise`, `reorderTemplateExercises`,
`addPlannedSet`, `removePlannedSet`, `updatePlannedSet`.

Session operations: `startWorkoutSession`, `addSessionExercise`,
`removeSessionExercise`, `reorderSessionExercises`, `recordCompletedSet`,
`editCompletedSet`, `finishWorkoutSession`, `cancelWorkoutSession`.

`startWorkoutSession` receives fresh session-exercise IDs explicitly (one per
template exercise). This keeps the operation pure; the service's `startSession`
convenience supplies UUIDs and the clock. An ad-hoc session starts empty and can
receive canonical exercises using `addSessionExercise`.

The service exposes `saveTemplate` (create only), `updateTemplate(previous, next)`,
`deleteTemplate(id, expected?)`, `listTemplates`, `loadTemplate`; `saveSession` (create only),
`updateSession(previous, next)`, `startSession`, `completeSession`, `cancelSession`,
`loadSession`, `listSessionHistory`, `listActiveSessions`, `loadRecoveryCandidate`
and `subscribe`.

Updates compare the complete normalized previous snapshot with current durable
data. This detects stale editors even when two edits share the same timestamp.
Inputs are detached before queueing. Template IDs/creation times and session
IDs/start times/template provenance cannot be changed by an update. Existing
session exercises retain their canonical ID, tracking contract and planned
snapshot. New exercises are validated against the current catalog.

TASK 25 supplies the optional reviewed template snapshot to `deleteTemplate`.
The comparison runs inside the mutation queue, so confirmation cannot delete a
template changed since it was displayed. Existing ID-only callers remain supported.

Templates list by updated time descending, then ID ascending. Session history and
active sessions list by start time descending, then ID ascending. Comparisons use
fixed ISO strings/ASCII IDs, without locale-dependent collation. Missing entity
loads return success with `null`; mutations of a missing entity return `notFound`.

Example (the native `workoutService` is supplied by composition):

```ts
const draft = createWorkoutTemplate({
  id: 'template-uuid', name: 'Strength', createdAt: now,
});
if (draft.ok) {
  const saved = await workoutService.saveTemplate(draft.value);
  if (saved.ok) {
    const renamed = renameWorkoutTemplate(saved.value, 'Strength A', later);
    if (renamed.ok) await workoutService.updateTemplate(saved.value, renamed.value);
  }
}
```

## Session lifecycle and historical independence

```text
inProgress ── finish with actual set data ──> completed
     └────── cancel, including empty ──────> cancelled
```

Completion requires at least one actual set somewhere in the session; it does not
invent results for skipped planned sets. Completed sessions require a valid
`completedAt`. Cancellation preserves recorded sets, has no completion timestamp,
and remains visible in history. Terminal sessions are immutable in this initial
API: no reopening, deleting history or post-completion correction flow is provided.

Editing/deleting a template never changes its started sessions. Deleted template
references remain valid provenance. Already snapshotted session exercises can be
recorded/finished/loaded even if a future catalog removes or changes the exercise.
Only new exercises/new templates depend on the current catalog lookup. No lookup
by exercise name is used.

## Persistence format and commit protocol

Storage prefix: `@chebufit/workouts/real` or
`@chebufit/workouts/developmentDemo`. Three keys:

- `/head`: schema version, committed slot (`a`/`b`), revision and previous committed
  slot/revision. A revision-zero/null-slot marker represents a durable empty store.
- `/a`, `/b`: complete versioned state snapshots, alternated for each commit.

Snapshot envelope:

```json
{
  "schemaVersion": 1,
  "mode": "real",
  "revision": 1,
  "units": { "weight": "g", "duration": "ms", "distance": "mm" },
  "templates": [],
  "sessions": [],
  "deletedTemplateIds": []
}
```

The service serializes full read/change/save transactions by repository identity
inside one JS runtime. The adapter separately serializes its storage calls and
checks the expected revision. On first save it writes the durable empty marker;
then it writes/reads back the inactive snapshot, and only then atomically replaces
the head pointer. Uncommitted staging data is never exposed as current state.
The previous committed snapshot is retained when a commit succeeds.

The storage port requires atomic replacement of a single key. Installed native
AsyncStorage uses atomic file replacement on iOS and transactions on Android;
there is no assumed multi-key transaction. Reuse the same storage-port object for
the same native store, as the application composition does. Failure before pointer replacement
leaves the old commit readable. A pointer-write failure that still reads the old
pointer returns `storageUnavailable`. Any ambiguous outcome returns `writeUncertain`:
the iOS adapter may expose a cached new pointer even if its native write failed.
Reads/mutations through that same storage port are then blocked until a fresh app
process reloads native storage. Creating another service/repository over the same
port does not clear the guard. There is no automatic retry or cached-data overwrite.
Successful writes are acknowledged only after the write promise fulfills and the
new pointer is read back. Callers must restart/reload durable state before deciding
whether to retry an uncertain operation; it may already have committed.

Absent keys mean a fresh store only when no snapshot survives. Malformed JSON,
invalid units/order/metrics, duplicate IDs, lost pointers and mismatched revisions
return `corruptData`; reads/mutations do not reset or overwrite those bytes.
`loadRecoveryCandidate` explicitly inspects the previous committed snapshot when
available; it never silently rolls back current data or writes a recovery value.

All methods return discriminated `WorkoutResult<T>` values. Other errors include
`invalidTemplate`, `invalidSession`, `invalidSet`, `invalidValue`, `invalidId`,
`invalidTimestamp`, `unknownExercise`, `duplicateId`, `notFound`, `invalidOrder`,
`invalidTransition`, `conflict`, `limitExceeded`, `unsupportedSchema`. Storage
exceptions do not escape the application API. Subscribers run only after an
acknowledged commit and cannot invalidate committed data.

## Migration strategy and limitations

- Schema version 1 is explicit in both head and snapshot. Unknown future versions
  return `unsupportedSchema`; they are not reinterpreted as v1 or reseeded.
- A future migration must preserve raw old snapshots, validate every converted
  record, commit a new inactive snapshot and then change the versioned pointer.
  It must define rollback/export and unit conversion explicitly. No migration is
  needed for this new storage namespace yet.
- Atomicity/conflict serialization covers one JS runtime. Multiple native
  processes, Watch writers or cloud sync need a transactional backend/coordinator;
  AsyncStorage has no cross-process compare-and-swap guarantee.
- Whole snapshots favor simple recovery over unbounded history scale. There is no
  automatic cleanup or retention policy. Capacity/storage errors preserve history.
- TASK 25 adds the template editor UI. No recovery UI, import/export workflow, session editor/logger UI, notifications,
  rest timer, workout rewards, cross-device sync or post-completion correction UI
  is built. Corruption requires explicit recovery/export tooling, not an automatic
  rollback that could hide newer records.
- An ambiguous commit acknowledgement deliberately requires a fresh process/native
  storage instance before normal reads/writes resume. The previous snapshot can be
  inspected through `loadRecoveryCandidate`; cache readback cannot clear this guard.
- Planned targets are retained as snapshots. The initial API does not evaluate
  progression, calculate volume across mixed units, or enforce all targets before
  completion. It does not alter exercise tracking metadata or invent distance-only
  catalog entries.

## Verification

`npm run test:workouts` uses the existing strict TypeScript compilation and Node
test runner with injected clock/IDs and in-memory key-value storage. Tests cover
all models, canonical references, integer units, optional weights, ordering,
immutable snapshots, lifecycle/history, CRUD, stale/concurrent editors, schema
handling, corruption, interruption before/after commit and recovery inspection.
The normal project suites and orange-economy simulation remain separate regressions.

TASK 26.1 adds `npm run test:active-workout`. New application starts are serialized
with a single in-progress-session guard. Old stored sessions remain readable; multiple
legacy active attempts produce an explicit conflict on resume, without data deletion.

## TASK 26.2 presentation boundary

The [Active Workout UI](ACTIVE_WORKOUT_UI.md) uses the existing execution service.
New sessions store an optional immutable workout `name` snapshot, and managed
cancellation stores optional `cancelledAt` for stable elapsed-time summaries. Old
schema-v1 sessions without either field remain valid. Explicitly confirmed partial
completion marks remaining slots skipped and finishes in one atomic commit;
unconfirmed/default completion still rejects pending slots.

## TASK 27.1 history and repeat boundary

[History and progress](HISTORY_PROGRESS.md) derive from the existing session array,
without another persistent history store. Old session snapshots remain readable;
missing catalog/templates do not invalidate actual measurements. New explicit
repeats may store optional version-1 `repeat` source/request-preference provenance.
The envelope stays schema v1; future provenance versions are rejected explicitly.
Repeat starts allocate fresh instances/targets, preserve the historical source,
and use the same revision-checked single-active transaction boundary.


## Pending completion delivery — 6 November 2026

Explicit completion commands add an optional `pendingCompletions` entry to the
same v1 snapshot as the terminal workout. A fact consists of `sessionId`,
`completedAt` (matching the saved workout), and `localDay` captured with the
original command. At most one fact per completed session is allowed. Older
snapshots without the field decode unchanged; the field is omitted once empty.
Previous app builds reject snapshots with this new field while facts are pending.

The application reads committed facts and acknowledges an exact matching fact
only after wallet confirmation. Acknowledgement changes only delivery metadata,
uses the same revision checks, and does not publish history updates. A staged
uncommitted slot never delivers a reward; a cold restart resolves an ambiguous
head from the durable pointer. Historical imports and cancellation do not create
new facts. The workout feature does not depend on Rewards.
