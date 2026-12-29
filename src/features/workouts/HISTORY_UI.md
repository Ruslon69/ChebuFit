# Workout history and progress UI — TASK 27.2

The Workouts tab links to `/workout-history` and `/workout-progress`.
History opens `/workout-history/[id]` with a stable saved session ID. No screen
edits historical records or substitutes current template targets for actual results.
TASK 27.1's existing service, repository, schema and analytics formulas are reused.

## Dates and filters

History defaults to completed workouts, newest first. The user can reverse ordering
and combine exercise, frozen template ID and inclusive local calendar date filters.
Input uses the displayed `DD.MM.YYYY` format in Russian and English. Invalid and
reversed ranges remain visible for correction and do not replace current results.

`localHistoryQuery` constructs local midnight with calendar components, then
converts it to a canonical UTC timestamp. End date is **next local midnight minus
1 millisecond**, rather than midnight plus 24 hours. This handles 23/25-hour DST
days. The service receives timestamps, never raw local `YYYY-MM-DD` strings.
Dates displayed in lists, details, charts and record sources use the local timezone.
The dashboard groups active days locally; it does not relabel the foundation's UTC
frequency buckets as local buckets.

Template options retain saved template IDs after deletion; deleted options are
marked explicitly. Current template names are selection metadata only. A missing
historical session name displays “Untitled workout”, never a renamed template.
Exercise labels come from the current catalog and details say so. Missing exercise
IDs remain selectable and readable, including measurements and saved tracking type.

## Read-only results

Detail cards use actual completed results and persisted execution slot order.
Skipped, extra and incomplete slots are distinguished. Legacy results without
execution metadata do not acquire invented skipped rows. Recorded reps, grams,
milliseconds and millimeters are formatted with exact metric scaling. Missing
weight stays absent; explicit zero stays zero. Optional saved exercise notes remain.
Saved workout duration is fixed at its persisted lifecycle endpoints.

The optional external-load total uses the foundation's exact gram-repetition sum.
Its label explicitly excludes body mass and unrecorded weights. It is not total
physical training volume.

## Progress and charts

Dashboard: all-time completed workouts, actual completed sets and distinct local
training days. Training frequency is completed workouts in the **28 local calendar
days ending today divided by four** (including zero-workout weeks). It is not a
lifetime average. Future-dated sessions do not enter that rolling count.

Exercise selection loads `getExerciseProgress`. Historical tracking contracts are
separate selectable groups; incompatible groups are never merged. Weight/reps,
bodyweight reps and time/distance have different cards and chart controls. Distance-
only observations default to distance; duration-only observations default to time.
No weight chart appears in a time/distance or bodyweight-only group.

Native View bars need no chart library. Each point is the **maximum recorded value
for one completed workout**, labelled by that workout's local start date. This is
separate from the service's latest recorded weight (which can be lower than the
workout maximum). There is no interpolation, empty-to-zero conversion or implicit
weight. Skipped/planned values never enter points. The horizontal plot retains all
points and exact numeric labels; the vertical axis shows zero, midpoint and max.
Each point has a VoiceOver date/value/unit label. Empty and single-point cases have
explicit guidance. Visual heights use ratios; labels use exact integers/BigInt,
including aggregates beyond Number precision. Maximum display precision is the
stored metric precision of 0.001 kg/second/meter.

PRs use the existing highest recorded weight, repetitions and external-load volume
per-set rules, separated by tracking type. Time/distance PRs remain withheld:
the catalog does not define when higher values are meaningful. Those measurements
and charts stay available without claiming that longer is automatically better.
No estimated 1RM, guessed working-set load or cross-tracking record is shown.

## Repeat safety

“Repeat workout” first opens an explicit confirmation with optional target reuse.
Only confirming invokes `startWorkoutRepeat`. Existing completed sets become optional
targets, skipped sets stay excluded, historical order/results remain unchanged.
The original completed session is not copied into a second history store.

The repeat controller guards synchronous double taps and retains the same request
ID/target intent across ordinary failures. An uncertain or unexpectedly thrown
write blocks further starts until app restart/durable recovery. Existing active,
busy, pending or unsaved-input state blocks repeat before the write. The service
also enforces the one-active-session rule against stale or concurrent callers.
After success the existing Active Workout UI restores the new managed session;
a failed restoration leaves an explicit retry/open action, not another start.

## UI states and localization

Feature messages follow the existing locale-based feature message pattern using
`appConfig.defaultLocale` and `AppLocale`. Russian is the application default;
equivalent English labels are provided. Runtime locale selection remains an
existing app limitation. History date inputs, selection sheets and exercise search
use keyboard avoidance, scrolling and explicit close/apply actions. Controls are
at least 44pt; long titles wrap. History list uses FlatList virtualization.

Loading, no history, no filter matches, no chart values, storage failure, corrupted
storage and future schema are separate states. Error states offer no destructive
repair, reset, reseed or silent partial salvage. Failed loading clears stale results;
request generations prevent late responses from replacing current selection/results.

## Validation and limitations

`npm run test:workout-history-ui` covers local date conversion/DST, actual detail
rows, exact localized decimals, chart data/type selection, dashboard frequency,
ordering/filtering, asynchronous selection and loading errors, repeat confirmation,
retries/conflicts/uncertain writes and navigation bindings. Native simulator QA
covers rendering, keyboard geometry, 320pt layouts, real repeat/recovery and errors.

The existing whole-state service is unchanged. Initial loading reads each completed
session's details to discover deleted exercise references and prepare chart data;
very large histories can load slowly despite virtualized list rendering. There is
no pagination, cloud sync, historical exercise-name snapshot, timed PR classification
or history editor. The supplied iPhone Duo is the native QA device; 320pt coverage
is a constrained content layout on that device, not a second physical simulator.

## TASK 27.3 — history UX polish

Chart columns have fixed 80 pt widths in a bounded horizontal ScrollView; the
40 pt axis leaves a usable viewport even at a constrained 320 pt screen width.
Labels use compact localized units for large values. Screen-reader labels retain
the exact observed values and dates. The chart never changes its source points.

Cards and recorded-set rows display at most two fractional digits. Rounding uses
integer arithmetic, including large string aggregates. `≈` marks rounded values;
positive values below the display quantum use `<0.01` (`<0,01` in Russian)
instead of appearing as zero. The exact formatter and all stored values remain
unchanged. Historical names are limited to three lines, with a separate scrollable
sheet for the complete selectable name.

Validation on 5 November 2026: typecheck, 484 tests / 18 suites, economy simulation,
production iOS export and native iPhone Duo / iOS 27.1 review, including 320 pt
constraints, horizontal scrolling, full-name sheet and duration/distance metrics.
QA used an independent backup and archived fixtures, then verified all AsyncStorage
keys and values restored byte-for-byte. Artifacts live in
`.artifacts/workout-history-polish/` and
`.artifacts/screenshots/workout-history-polish/review/`.
Visual approval and the combined TASK 27.1–27.3 commit remain pending.

## Integration and history loading — 5 November 2026

The owner approved TASK 27.3 visually and selected integration of existing flows
as the next sprint. No commit or push was authorized or performed.

`getWorkoutHistorySnapshot` derives the full completed list, filtered summaries
and complete chart details from one durable repository revision. After loading,
the controller derives exercise metrics from those validated details, sharing
the aggregation function with standalone progress queries. The list omits
progress calculation. A populated screen uses three key reads, independent
of saved-session count. Switching exercises on the loaded chart uses zero
additional reads. Query validation, corruption handling,
legacy terminal status queries, exact measurements and read-only guarantees remain.

The Progress tab composes `WorkoutProgressScreen` through its public UI entry
point, with an embedded mode that leaves the tab navigator in charge of its header
and vertical safe areas. Standalone workout progress and history routes remain.

Synthetic Node.js measurements with 18 sets per workout, using the actual JSON
repository decoder and an in-memory transport: 500 sessions went from 35,931 ms
and 1,509 key reads to 425 ms and six key reads. These are development-Mac
measurements, not timings measured on a physical iPhone. The old and new benchmark
results are archived in `.artifacts/project-audit-2026-11-05/`.
