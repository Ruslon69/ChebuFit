# Workout builder — Phase 1 (TASK 25)

The Workouts tab lists locally saved templates with names, exercise counts and
last-edited dates. Its create action is visible above the empty-state card. The
existing catalog remains accessible. Template cards open the editor; deleting a
template requires confirmation and preserves session history. The workouts tab
uses its own actions rather than the global nutrition/water Quick Add lane.

`/workout-builder` creates a template; `/workout-builder?id=<stable-id>` edits it.
The root Expo Router stack owns the screen; tabs retain their existing destinations.
The exercise picker is a native modal within the editor, so selecting exercises
does not remove or recreate the unsaved draft. It delegates text/group queries to
the existing catalog, preserves selection order and uses integrated artwork.
Repeated exercises can be added in a later selection with distinct instance IDs.

## Architecture

- `model/workoutBuilder.ts`: raw input drafts, exact metric conversion, validation
  messages and deterministic dirty comparison. Existing domain parsers/operations
  remain responsible for template and planned-set validity.
- `application/WorkoutBuilderController.ts`: one instance per editor route. It
  loads the reviewed base snapshot, holds unsaved text, applies pure domain
  add/remove/reorder/set operations and calls the existing service to save.
- `application/WorkoutTemplateListController.ts`: explicit load/delete states,
  last displayed data on failures, synchronous deletion lock and reviewed-snapshot
  conflict protection.
- UI uses the existing design tokens, cards, buttons, icons, artwork and safe-area
  screen primitives. No dependency or UI library is added.

Exercise order uses accessible up/down controls, with unavailable boundary actions
disabled. Set removal compacts order through the domain. Each selected exercise
starts with one empty planned set; targets and weight remain optional. Empty
templates are valid editable plans, as supported by the domain.

## Inputs and saving

Names are required, trimmed at save and limited to 120 characters. Optional
descriptions expand with their content and accept paragraphs up to 2000 characters.
CRLF/CR pasted into the form is normalized to LF when saved. Names and exercise
notes retain their single-line validation; other control characters are rejected. Repetition
targets accept nonnegative safe integers. Decimal values accept a dot or comma,
with up to three decimal places. Invalid raw text stays visible with an error;
it is never silently rounded, clamped or written. Empty weight stays absent and
differs from explicit zero. Stored units remain grams, milliseconds and millimeters.
Rep tracking shows repetitions/weight; duration tracking shows time/distance/weight,
consistent with the current domain tracking contract.

The controller locks synchronously before awaiting persistence, disables form
mutations during a write and keeps a successful save locked until navigation.
The picker separately guards its add action against rapid duplicate submission.
Successful saves return to the template list. Editing passes both the reviewed
base and new value to `updateTemplate`; it never reloads over a dirty editor.
Deletion passes the reviewed snapshot into an atomic service comparison.

## Data safety and navigation

Expo Router `usePreventRemove` protects dirty forms for header back, swipe-back,
hardware back and other route-removal actions. Leaving a dirty editor requires
discard confirmation. Cancelling that confirmation keeps all raw fields. Navigation
away during a pending save is blocked. The native keyboard can be dismissed with
the header's Done action or an interactive scroll. The save action stays above
the keyboard. One KeyboardAvoidingView owns keyboard avoidance using the native
header height; this screen disables the ScrollView's extra keyboard inset to avoid
double spacing. The footer occupies normal layout space and applies the bottom
safe area once, with a consistent 16pt visual gap. It omits the status caption while
the keyboard is open. Other Screen users retain their previous inset behavior.

Storage is checked even before showing a new-template form. Corrupt or unsupported
data is never treated as an empty store and is never reset by the UI. Ordinary
write failures retain the draft and allow explicit retry. Conflicts retain edits
and explain that the latest template must be reopened; there is no force overwrite.
`writeUncertain` permanently blocks further saves for that editor/store until a
fresh app process reloads native storage. The restart explanation remains visible;
raw fields may still be edited and survive until the editor closes or app restarts.

## Scope and verification

No active workout execution, session logging, rest timer, rewards, cloud sync,
drag-and-drop ordering, durable unsaved-draft autosave or recovery/export UI is
implemented. Unsaved drafts live in memory; app termination/restart loses them.
Completed templates remain in the versioned local repository.

## TASK 25.1 polish and drag decision

Reorder arrows now form a quiet paired control with position text, explicit
accessibility hints and a position announcement after moving. Visual icons remain
22pt inside 44×44pt controls. Text fields, picker chips, template links and Done
also have explicit minimum touch sizes; native QA measures actual bounds.

The evaluated [react-native-draggable-flatlist](https://github.com/computerjazz/react-native-draggable-flatlist)
requires Gesture Handler and Reanimated. [SDK 58 Reanimated installation](https://docs.expo.dev/versions/v58.0.0/sdk/reanimated/)
also requires Worklets. The installed Expo native-module manifest lists SDK-matched
versions (Gesture Handler ~3.3.0, Reanimated 4.7.1, Worklets 0.13.0), but these
packages are not dependencies of this app. Adding all three plus a reorder library
and replacing the existing scroll container with its nested gesture-aware variant
is a larger change than this polish task. No claim of tested third-party SDK 58
compatibility is made. A custom PanResponder solution would need its own reliable
auto-scroll and variable-height/input gesture coordination. Arrows are retained;
there is no decorative drag handle that implies an unavailable gesture.

User-facing error text is shorter and specific to load/save/delete. Controllers
retain the original structured failure code and path separately from display text;
the domain/repository error contract and recovery guards are unchanged. Multiline
descriptions are a narrow validation extension, with no persistence format or
schema-version change. Existing saved descriptions continue to load unchanged.

Polish evidence and contact sheets are under
`.artifacts/screenshots/workout-builder-polish/`. New regressions cover multiline
round trips, control characters, editor dirty state, growth/shrink sizing, footer
safe-area/keyboard spacing, retained diagnostics and reorder persistence.

`npm run test:workout-builder` exercises the actual controllers with the catalog,
domain service and key-value adapter: create/edit/delete, selection/order, target
editing, optional weights, invalid input, unsaved changes, duplicate saves,
conflicts, corruption, future schemas and ambiguous writes. Native QA artifacts
and owner review sheets are under `.artifacts/screenshots/workout-builder-phase-1/`.
This task intentionally leaves changes uncommitted for visual owner review.
