# Workout history and progress foundation — TASK 27.1

The TASK 27.2 consumer is documented in [HISTORY_UI.md](HISTORY_UI.md). The
foundation scope and formulas below remain unchanged.

History and analytics are immutable read projections of the existing validated
`WorkoutStateV1.sessions`. There is no second history store, materialized analytics
table, migration/reseed, or history UI. Read operations never write, adopt a legacy
session, allocate IDs or start a workout. Existing Active Workout behavior remains.

## Application API

The existing `WorkoutService` exposes:

```ts
await service.listWorkoutHistory({
  order: 'newestFirst',       // default; or oldestFirst
  status: 'completed',        // default; cancelled or allTerminal are explicit
  from: '2026-01-01', to: '2026-01-31',
  exerciseId, templateId,     // optional canonical/frozen references
});
await service.getWorkoutHistoryDetails(sessionId);
await service.getExerciseProgress(exerciseId, {
  from: '2026-01-01',
  durationRecord: 'higherIsBetter', // optional, only with known movement meaning
});
await service.prepareWorkoutRepeat(sessionId, true); // read-only preview
```

Every operation returns `WorkoutResult<T>`. Missing detail IDs and active sessions
return `notFound / historySession`. Invalid filters are explicit errors, not an
empty successful result. The older `listSessionHistory()` API keeps its existing
completed-and-cancelled contract for existing callers.

Pure projections, repeat builders and types are exported through the feature
index. Native consumers use the already composed `workoutService`; importing the
foundation adds no subscription, clock, background task or UI entry point.

## History read model and filtering

- Summary: session identity, frozen optional name, template reference, terminal
  status, start/end timestamps, duration, performed exercise/actual-set counts,
  skipped/unresolved counts, external-load volume and optional repeat provenance.
- Details: frozen exercise ordering, canonical IDs, tracking snapshots and notes;
  exact completed sets with repetitions, grams, milliseconds, millimeters and
  optional recorded timestamps; execution slot IDs/order/source/result bindings,
  skipped slots and unresolved counts where those were originally recorded.
- `name` is only the saved session name. `currentTemplateName` is explicitly
  current metadata, never a claim about an unnamed old workout. Deleted/missing
  templates produce `templateAvailable: false` and leave history accessible.
- Exercise names are current catalog metadata with an availability flag. Missing
  or changed catalog entries do not hide historical measurements. A changed
  tracking mode is flagged and never replaces the saved tracking contract.
- Legacy sessions without execution metadata return `legacyUnlinked`, null skip/
  unresolved counts and null execution slots. Unrecorded skips are not invented.
  Cancelled legacy history without `cancelledAt` has unknown/null duration.

Dates filter **session start**, with inclusive bounds. Canonical UTC instants are
accepted; `YYYY-MM-DD` means 00:00:00.000Z through 23:59:59.999Z. Invalid calendar
dates, noncanonical timestamps, reversed ranges, invalid IDs, unknown keys and
unknown sort/status values fail. Future UI must convert user-local date ranges
to UTC explicitly. Sorting uses start time and then lexical session ID as a stable
tie-breaker in either direction. Exercise filters match frozen exercise rows,
including all-skipped rows; template filters use the frozen template ID.

Completed duration is `completedAt - startedAt`. Cancelled duration uses
`cancelledAt - startedAt` when known. No display clock extends terminal duration.
Performed exercise count counts exercise instances with at least one actual set.

## Progress calculations

Only completed workouts contribute. Each canonical exercise has separate groups
for every historical `trackingType`: `weightReps`, `reps`, `duration`. Even if the
catalog changed that exercise later, incompatible contracts are never combined.

Each group returns:

- Total actual completed sets, plus exact total reps, duration and distance for
  metrics that were recorded. A metric with no observations is null, not zero.
- Last recorded weight and maximum recorded weight; maximum repetitions.
- Chronological weight observations with session/row/result identities and source
  times. Unweighted sets do not insert zero-valued weight points.
- Frequency: distinct completed workouts with an actual matching set, distinct
  UTC start dates, and workout count per UTC date. Multiple sets or repeated rows
  in the same workout count once. All-skipped rows contribute no frequency.
- Exact recorded external-load volume and personal records.

“Last recorded weight” means the last completed-set observation containing an
explicit load. The current model has no warm-up/working-set classification, so a
true working-set-only weight cannot be inferred. Consumers must not label a
missing current weight as the last known weight without retaining its source date.

Set chronology uses the actual `completedAt` when present. For old records without
it, session completion is only a deterministic **ordering fallback**: returned
`recordedAt` stays null. Further ties use session start/ID, exercise order, result
order and result ID. Weight progression exposes all such source references.

All stored measurements remain nonnegative safe integer units. Aggregate sums and
weight × reps products use `BigInt` internally and return canonical decimal
integer **strings**, so they remain exact and JSON-safe beyond Number's aggregate
range. Counts of rows/sets/workouts remain bounded ordinary integers.

## Recorded external-load volume

```text
gramRepetitions = sum(BigInt(recordedWeightGrams) * BigInt(actualRepetitions))
kilogramRepetitions = gramRepetitions / 1000, formatted as an exact decimal
```

Only actual sets with both an explicitly recorded weight and repetitions
contribute. Planned targets, skipped/pending slots, absent weights, and timed/
distance sets without reps do not. The weight contract is recorded external load;
the calculation never reads a body-mass/profile field or adds bodyweight. A reps
exercise with explicitly recorded extra load can contribute that load alone.

The result is labelled `kind: recordedExternalLoad`, unit `gram-repetitions`, with
contributing-set, missing-weight and non-repetition coverage counts, and
`totalPhysicalTrainingVolumeAvailable: false`. No contributing observations means
null volume. Explicit zero weight or zero reps is a measured zero, not missing.
This is **not total physical training volume**, and incomplete load coverage is
not presented as complete coverage. Legacy user-entered load semantics cannot be
reconstructed beyond the recorded weight contract.

`formatRecordedExternalLoadVolume()` converts the exact string into kg × reps
with up to three decimal places; it does not use floating-point multiplication.

## Personal-record rules

Within one exercise/tracking group, detect highest recorded weight, highest reps
and highest external-load volume **per set**, using observed units only. Ties keep
the earliest deterministic source and expose how many sets match the record.
Absent/inapplicable measurements return null. No e1RM, speed or cross-exercise/
cross-tracking comparison is inferred.

Duration and distance need movement-specific meaning. They produce longest-duration
or longest-distance records only when the caller explicitly supplies the matching
`durationRecord` / `distanceRecord: higherIsBetter` rule for that exercise query,
and only for its duration-tracking group. The default withholds those PRs: a longer
time is not automatically a better timed effort. Aggregates remain available
without any PR rule. The future product layer must select meaningful rules; no
new speculative catalog classification is written here.

## Repeat workout

1. Preview a completed session using `prepareWorkoutRepeat(id, reuseTargets)`.
   Preview allocates no IDs and writes nothing. It preserves exercise order/notes,
   includes actual completed sets in execution-slot order (legacy result order
   when no linkage exists), and excludes skipped/pending slots.
2. An explicit user action supplies a fresh stable request ID, `confirmed: true`
   and an explicit `useCompletedSetsAsTargets` boolean:

```ts
await service.startWorkoutRepeat({
  sourceSessionId, requestId, confirmed: true,
  useCompletedSetsAsTargets: true,
});
```

3. The service re-reads validated durable source data and creates exactly one new
   managed in-progress session in the existing serialized revision-checked commit.
   Historical sessions/templates are untouched. All new row/plan IDs are fresh;
   actual results are empty, slots pending, timer null and rest at the normal 90s
   default. No previous timer, actual timestamp or acknowledged result is reused.
4. Target reuse copies only the recorded metrics (including explicit zero), never
   missing weight or old uncompleted plan targets. With reuse disabled, completed
   set count is retained as empty target slots. An all-skipped exercise retains
   its row but gets no suggested slots; future UI can add extra sets explicitly.
5. Frozen template references/names survive template edits/deletion. A missing or
   incompatible current exercise blocks the whole start, rather than dropping or
   remapping a row. Preview/history remain readable for inspection.

The one-active-session guard also covers legacy starts and concurrent services.
Retries with the same request/source/target preference return the same session,
including terminal history, without another write. Reusing the identity for a
different intent conflicts. A successful caller can restore the existing active
controller and navigate later; no repeat button or history UI is added now.

New repeat sessions add only optional `repeat` provenance:
`{ schemaVersion: 1, sourceSessionId, useCompletedSetsAsTargets }`. The existing
schema-v1 storage envelope and all old records stay readable without migration.
Unknown provenance versions fail as `unsupportedSchema`. Older app binaries that
reject new optional fields are not a supported downgrade path. Provenance binds
retry intent and does not duplicate the historical session's measurements.

## Safety, tests and limits

Repository decoding validates the whole state before any projection. Corrupt JSON,
invalid/incomplete actual sets, invalid timestamps, malformed links and unknown
schemas propagate explicit errors, even outside a requested filter. There is no
partial-result salvage, silent deletion, reseed or fallback to an older snapshot.
Missing catalog/template metadata is distinct from corrupted measurement data.

Read storage failures write nothing. Ordinary repeat failures retain history;
ambiguous writes keep the existing `writeUncertain` port guard. Only fresh process/
port recovery reads durable state before deciding whether the repeat committed.

`npm run test:workout-history` covers ordering/filters/details, UTC boundaries,
legacy/missing metadata, grouped progress, frequency, exact arithmetic, missing/
zero loads, PR policies/ties, repeat identity/order/targets, template deletion,
concurrency, schema corruption and ordinary/ambiguous storage failures.

This is an in-memory projection over existing whole-snapshot storage, with the
existing 10,000-session capacity and single-JS-runtime serialization limits. No
pagination, persisted PR notifications, working-set classification, cloud sync,
history UI, reward issuance, automatic repair or cross-process CAS is introduced.
