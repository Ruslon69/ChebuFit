# ChebuFit architecture

## Local development artifacts

All ChebuFit-generated development artifacts must stay under the project root.
Save task screenshots and visual validation captures in
`.artifacts/screenshots/task-XX/` (for example, `task-19` or `task-18.1`). Use
other sensible `.artifacts/` subdirectories for temporary runtime scripts, logs,
exports and validation output. Do not create `~/Desktop/ChebuFit-TaskXX` folders.

`.artifacts/` is ignored local workspace storage and excluded from Metro through
`metro.config.js`, so old exports and QA snapshots are not indexed as app source.
Do not commit screenshots or
temporary runtime artifacts. Source code, tests, documentation and production
assets stay in their normal tracked locations. Preserve existing captures when
organizing artifacts and never silently overwrite different files.

## Responsibilities

- `expo-router/entry` registers the app; `src/app/_layout.tsx` composes its root
  stack and application-level providers. Keep only routes/layouts in `src/app`
  because Expo Router treats other files there as routes too.
- `src/app` owns navigation and cross-domain screen composition. Feature screens
  live with their feature and are exposed through thin route wrappers. Future
  application composition will choose adapters and supply them to use cases.
- `src/features/{onboarding,profile,settings,nutrition,water,workouts,progress,rewards}` owns each
  product domain. `src/features/today` composes the daily overview presentation from
  a typed `TodayViewModel`. The route supplies the saved profile, current date,
  wallet, water, Nutrition diary totals, and workout state through hooks. Successful water adds expose
  a persisted goal-crossing fact; composition processes rewards. Initial loading
  shows unavailable values, never fake zeroes.
- `src/features/rewards/domain` owns pure event evaluation, configurable rewards,
  stable local-day/week and lifetime identities, caps, qualified active-day
  milestones, welcome eligibility, and integer ledger calculation. Its public
  `index.ts` exposes contracts and a separate mock fixture. See its `README.md`
  for identity rules and the future atomic persistence requirements. Approved
  amounts and pricing guidance are documented in `docs/ORANGE_ECONOMY_V1.md`.
- `src/features/rewards/application` owns the wallet schema, repository port, and
  serialized wallet service. No React/native/storage SDK imports belong there.
- `src/features/water/domain` owns pure integer quantities and transitions; its
  `application/` owns versioned daily state, the repository port and serialized
  service. No React/native/storage SDK imports belong in either layer.
- `src/features/nutrition/domain` owns per-100g snapshots, fixed-precision entry/meal/day
  calculations and targets. Its application layer owns correctable diary CRUD,
  versioned state, repository port and serialized service. See its README for
  precision, provider-neutral snapshots, serving extensions and reward boundaries.
- `src/features/settings` owns the visibility of the Today weight card. Its
  application hook subscribes both Today and Settings to one preference, stored
  separately from measurements. Only the user's feedback text and the public
  app name and version reach the system share sheet. No recipient is preset.
- `src/features/profile` owns the local display name and profile screen.
  Its pure application service owns validation and persistence contracts.
  Application composition edits goals through the existing Nutrition and Water
  services, keeping each section independently saveable.
- `src/application` composes AsyncStorage wallet/water/nutrition adapters, services and React hooks,
  alongside application UI shared across routes such as the Quick Add preview modal. Keep it outside the file-based route directory.
- `src/shared/ui` contains reusable, product-neutral React Native components.
- `src/shared/theme` contains semantic light-theme design tokens, with no runtime React dependency.
- `src/shared/config` exposes non-secret application defaults. The display name
  comes from `app.json` so native and JavaScript configuration stay aligned.
- `src/shared/i18n` holds typed messages. `useMessages` selects the configured
  locale centrally; Russian is the current development default. Move selection into an app provider
  when user/device locale selection is implemented; add pluralization and formatting
  tooling when real localized features need it. Never translate stored domain IDs.
- `src/shared/utils` and `src/shared/types` document homes for genuinely shared
  pure helpers/contracts. Shared local-calendar capture and validation live here.
- `src/infrastructure/{rewards,water,nutrition}` implements feature repositories through narrow
  key-value ports, supplied with AsyncStorage in application composition. Other
  `src/infrastructure` integrations are added when needed. Root `assets/`
  continues to hold Expo app icons; future exercise media belongs with workouts.

## Correctable tracking, historical economy

User-entered tracking records are correctable; reward and economy ledger
transactions are immutable/idempotent historical records.

Water quantities, nutrition entries (including grams/meal placement), body weight
and measurements, and workout exercises/sets/reps/loads must support appropriate
edit/delete/correction flows as their features are built. Corrections update the
tracking source; they do not erase orange grants, active days, or welcome rewards.
Re-qualifying an already rewarded logical achievement must remain idempotent.

Orange grants, future cosmetic purchases, and future refunds/reversals are
ledger-style history. Do not silently delete/edit ledger entries to mimic a
tracking correction. A refund or reversal is a new explicit transaction, linked
to the original when that capability is implemented. No purchasing/reversal
implementation is introduced by this principle.

## Dependency direction

Application composition depends on features, shared code, and concrete adapters.
Within an implemented feature, presentation calls application operations; those
operations depend on domain rules and feature-owned interfaces. Infrastructure
implements these interfaces and may depend on service/platform SDKs. Domain and
application logic must not import infrastructure implementations or React Native.
Shared code must not import features or infrastructure.

Keep models, validation, calculations, and invariants in pure TypeScript beside
their feature. As a feature grows, use `domain/`, `application/`, and `ui/` folders
only when they have real contents. Add explicit public exports when other features
need them. Cross-domain workflows belong in application composition or explicit
feature contracts, avoiding cycles and imports of another feature's internals.
For now use relative imports; no alias tooling or generic service framework is needed.

## External services and persistence

Define a narrow interface in the consuming feature when an operation first needs
product lookup, authentication, or storage. Implement Supabase, food-provider, or
local-storage adapters in infrastructure. Pass implementations explicitly from the
application layer. Map SDK objects and wire formats at the boundary; do not scatter
network calls or platform APIs through domain code or UI components.

Client configuration is public in a mobile bundle. Keep server secrets out of
client code and Expo configuration even when their source `.env` file is ignored.
The orange wallet is the first local persisted feature: one schema-v1 JSON record
per demo/real namespace, with canonical ledger plus an explicit demo seed. There is
no database, generic repository base class, or cloud sync policy. Its in-process
queue protects local operations; future backend writes must enforce identity, caps,
ledger, and balance updates atomically. Local storage is not a security boundary.

## Domain constraints to carry forward

- Nutrition diary entries preserve the nutrient snapshot used when logged,
  together with serving quantity and units. Source product updates do not change
  historical diary values.
- Exercise media references first-party local CHEBU-01 illustration keys, with an optional
  thumbnail override. A presentation registry binds approved assets; one canonical
  illustration can serve both contexts. Missing assets use a neutral fallback.
  Future technique frames/animation may extend media without replacing ExerciseId
  or the exercise model; those renderers are not implemented yet.
- Workouts own platform-neutral session identity and rules. Future native watchOS
  code will exchange versioned, serializable session data/events through a watch
  adapter, using the same logical session IDs as mobile persistence/backend sync.
  Map transport payloads at the boundary. Design retries, deduplication, offline
  behavior, and conflict resolution with the session model before building sync.
  The watch companion will not depend on React Native screens or JavaScript objects;
  a language-neutral contract can be implemented in both TypeScript and Swift.

## Current scope

The root renders a four-tab navigation shell and a separate onboarding placeholder.
Shared visual primitives follow `DESIGN_SYSTEM.md`. The internal `src/development`
showcase is reachable through a development-only route/header control, outside tabs.
Today uses its current local date/greeting and saved workout projection from
`src/application/today/useTodayOverview.ts`. The display name comes from the local
Profile service. Profile saves goals through the existing Water and Nutrition
services. See `docs/PROJECT_STATUS.md` for current integration scope.
Nutrition totals/targets/meals come from `src/application/nutrition/useDailyNutrition`,
with only display rounding in the feature projection. No canonical nutrition
aggregates remain in Today mocks. Nutrition seed/read/relaunch never grants oranges.
Water is real per-day state consumed through `src/application/water/useDailyWater`
and persisted by the Water service; Today owns no canonical water quantity. The Today
header uses CHEBU-02 (`mascotAssets.greeting`) as decorative artwork in its bounded
profile-side column. Its orange balance is asynchronously reconstructed from the
local wallet. Development uses an explicit 248 demo opening credit and empty ledger;
real-mode wallets start at zero in a separate namespace. The first integrated reward action is a Today water-goal transition. Application
composition commits water/active-day/welcome credits in order and shows one
notice for the actual positive total. Presentation policy selects a brief micro
toast for ordinary grants, or a compact CHEBU-07 celebration when newly granted
welcome/milestone credits are present. Both are nonmodal and dismissible. Committed catalog food additions also use
the existing meal/active-day/welcome reward producer. The store remains unconnected.
Meals/history open existing tabs. Today workout navigation opens the active
session or the saved-program list; it never starts a new workout implicitly.
Quick Add connects food/barcode (explicit local date and editable suggested meal),
250 ml water additions with the existing goal-reward producer, and the workouts
tab. Profile remains a preview. Main Progress composes the public workout UI entry
point in its route, rather than importing another feature screen into its domain.
Water uses versioned daily records with integer ml and historical goal snapshots,
separate from the wallet. Both use the existing AsyncStorage adapter pattern and
serialize local operations; cross-device/feature atomicity is not provided. See
`src/features/water/README.md` for the explicit-date API and future Watch contract.
Nutrition additionally persists versioned daily diaries with food snapshots; targets
remain separate current goals. Food discovery uses the replaceable OFF adapter;
authentication, backend sync and a Watch target remain future work.
Add concrete abstractions with their first consumer instead of filling each
documented layer in advance.

## Navigation

Expo Router owns file-based deep links and generated route types. Its JavaScript
tabs provide the four primary sections, with a native root stack for other flows:

```text
src/app/
  _layout.tsx            root stack; initial route is (tabs)
  (tabs)/
    _layout.tsx         four explicitly declared tabs
    index.tsx           Today at /
    nutrition.tsx       /nutrition, persistent daily diary
    workouts.tsx        /workouts
    progress.tsx        /progress
  add-food.tsx          /add-food, catalog search + selection; explicit date/meal
  scan-food.tsx         /scan-food, camera/manual discovery; explicit date/meal
  personal-food.tsx     /personal-food, create/edit local food; explicit date/meal
  exercises/index.tsx   /exercises, local exercise search and filters
  exercises/[id].tsx     /exercises/:id, stable-ID technique detail
  profile.tsx           /profile, edit display name and goals
  onboarding.tsx        /onboarding, outside the tab shell
  design-system.tsx     development-only visual review, outside the tab shell
```

The app currently opens Today. Onboarding is independently reachable by deep link
and its temporary continue action returns to Today; it does not record completion.
When onboarding/auth state exists, introduce root `Stack.Protected` guards and an
explicit loading state. Those guards must gate both tab routes and protected
detail/modal routes, including incoming deep links. They do not replace backend
authorization. No fake onboarding or authentication state is introduced now.

The Today header opens Profile in the root stack. Scanner and Quick Add are also
outside the tab list. Add root stack routes for product details, weight entry,
and measurement entry when those features are built. Detail routes receive IDs
and their application operations load the data. Modal entry or scanner flows can
set `presentation: 'modal'` on the root stack screen. Create a nested stack inside
a tab only when it needs its own navigation history.

Navigator headers and the in-flow tab bar own vertical safe areas; tab placeholders
apply horizontal safe areas. Today and Nutrition own their top safe area with the navigator header
hidden. The tab scene reserves a small action lane above the bar so global Quick Add never
covers card content. Standalone onboarding also applies the bottom inset.
Avoid an absolute-positioned tab bar unless content explicitly accounts for it.
`Screen` uses safe-area-context and allows explicit edges for other layouts.

Set `scheme: 'chebufit'` for future native deep links. Until a native build includes
that scheme, test Expo Go using `exp://127.0.0.1:8081/--/onboarding` and equivalent
paths. Typed routes are generated into ignored `.expo/types` when Expo starts;
start Expo once before type checking a fresh checkout. Keep the generated types
and `expo-env.d.ts` in TypeScript's include list and out of Git.

Expo Router pulls in `react-dom` transitively. Its version is pinned to the installed
React version via an npm override so optional web peers cannot select an incompatible
newer renderer. Revisit the pin alongside a future Expo/React upgrade; no web UI or
additional direct web dependency is introduced here.

Food discovery belongs to `src/features/food-catalog`, separate from diary storage.
Application composition injects provider/recent ports and coordinates committed
real adds with Rewards. Infrastructure supplies Open Food Facts by default, an
explicitly selected development fixture provider, and a versioned recent-food
adapter. Remote search requires deliberate submission and conservative rate
spacing; see `docs/OPEN_FOOD_FACTS.md` for data validation, attribution and privacy. Provider-neutral snapshots keep
existing diary history independent of future network/provider changes. The existing
reward feedback is hosted once at application root so both Food and Water can
present persisted grants across navigation. See the feature README for details.

Barcode discovery is a separate root route opened from Add Food. Its pure catalog
controller normalizes camera/manual input, locks duplicate callbacks and calls the
existing provider barcode port. It never adds diary entries or grants rewards.
Found food reuses the same selection, quantity, Add, recents and reward operation
as search. Camera SDK access stays in feature presentation; focus/background/lookup
state gates the preview. See `docs/BARCODE_SCANNING.md` for permission and privacy
boundaries and physical-device verification status.

Personal foods live in `src/features/personal-foods`, with a separate schema-v1
repository and serialized service; production starts empty. This catalog is not
owned by diary snapshots or Recents. Discovery composes immediate local search
alongside deliberate OFF search, and personal-first barcode lookup. Shared Add
resolves current personal values and stores a detached Nutrition snapshot. Catalog
edit/delete never changes historical diary/economy records. Personal Recents are
reconciled with canonical identity and deleted references are hidden/cleaned. See
`src/features/personal-foods/README.md` for limits, form flow and future sync.

The Workouts feature owns the approved 60-exercise v1 local catalog with immutable
stable-ID reads, permanent EX-001…EX-060 public numbers, eight browsing groups,
detailed muscle/equipment filters and optional first-party CHEBU-01 media references.
Numbers never depend on sorting/array position and are never reassigned; additions
start EX-061. Compatible alternate slugs resolve to retained canonical ExerciseIds. `/exercises`
and its detail route use it without storage or networking. Future templates should
reference ExerciseId; historical sessions need appropriate snapshots/versioning.
See `src/features/workouts/README.md` for taxonomy, content and future Watch/custom
exercise boundaries. Workout builder, managed session logging and history/analytics are implemented;
see its `WORKOUT_DOMAIN.md`, `ACTIVE_WORKOUT.md` and `HISTORY_UI.md`.

## Workout completion rewards

An explicit workout-completion command writes a `pendingCompletions` fact in
the same revision and slot as the completed workout. The existing head pointer
confirms both together. The fact contains the session ID, original completion
instant and local calendar day, captured once and preserved across retries and
timezone changes. Saves of historical/imported sessions, cancellation and reads
never create a fact. The decoder rejects duplicate, orphaned or mismatched facts.

The service publishes a fact after a confirmed live commit. Application
composition also reads only pending facts when the app launches or returns to
the foreground. It sends the existing wallet batch (workout, qualified active day,
eligible welcome) with stable per-session event IDs. Wallet processing and delivery
acknowledgement are separate, replay-safe operations; no cross-store atomicity is
claimed. The workout snapshot removes a fact only after wallet confirmation.
A replay with no new credits explicitly confirms the unchanged wallet to avoid
retiring the fact on cached readback of a rejected native save.

Only a confirmed positive batch shows a reward notice. If the wallet commit
survives but the fact remains, startup confirms the same ledger and clears the
fact without a second increment. Wallet failures leave the workout unchanged;
summary/list feedback can retry the reward. If acknowledgement itself fails, the
fact remains recoverable, and confirmed credits are not reported as a wallet error.
Retiring a fact does not notify history/dashboard observers. The optional v1
field is absent when empty; existing snapshots without facts need no migration
or historical backfill. Older readers that reject unknown v1 fields cannot open a
snapshot while this field is present. Food and water keep their separate existing
commit behavior.
