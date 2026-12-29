# First run

The root FirstRunGate checks local storage before mounting the diary, daily
records and reward runtimes. New users can enter an optional display name,
a water goal and nutrition targets. Back keeps the draft for this session.
Set up later writes only a completion marker. Settings remain editable in Profile.

The key `@chebufit/onboarding/{real|developmentDemo}` is separate per mode.
With no marker, existing ChebuFit keys for the same mode bypass setup without
rewriting any records. The marker contains no personal information.

All fields are validated before the first write. The saving-v1 marker precedes
the existing water, nutrition and profile service calls. Writes are independent.
After an interruption the next launch restores committed values and offers
setup again. Unsaved input is kept only in memory. Only a successful save of
all three sections or an explicit skip writes done-v1.

First run sets the water default before the first day exists. Editing the
goal later in Profile still preserves the goal of the current day.
Today displays millilitres as litres with up to three decimal places.

Run `npm run test:profile` for profile and first-run regression tests.
