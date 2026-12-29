# Profile

Profile owns the saved display name and the screen for editing daily goals.

`ProfileService` validates names, serializes saves per repository identity, and
publishes committed changes. Its state is versioned. Missing data yields an
unnamed profile, and an empty saved name clears the greeting name. Corrupt or
unsupported data returns an error for the caller to handle.

`KeyValueProfileRepository` uses `@chebufit/profile/real` and
`@chebufit/profile/developmentDemo`. The application composes the repository
with AsyncStorage. Today reads the saved profile and opens `/profile`.

Nutrition and Water retain ownership of their goals. Each profile section saves
independently through its existing service. Nutrition changes update current
goal calculations. Water saves first establish today's record with its existing
goal, then change the default for later days. Tracking records and pending
reward facts are preserved.

Forms accept a decimal comma or point and convert to the existing integer units.
Name, water, and nutrition sections keep their own validation, save status, and
retry state. A focused numeric field offers a nearby control to dismiss the
keyboard, and iOS uses the same localized label for its keyboard action.

Run `npm run test:profile` and the existing personal-food, Nutrition, Water,
wallet, and reward tests when changing shared parsing or goal integration.

## Meal plan

The profile edits the optional meal selection through NutritionService.
Saving an empty selection disables the plan. These settings are independent
of nutrient targets and do not produce reward events.
