# Infrastructure

`rewards/KeyValueOrangeWalletRepository.ts` implements the rewards-owned repository
using one versioned JSON value per demo/real wallet key. Application composition
supplies AsyncStorage through a narrow port; tests supply a memory-backed port.
Validation/schema handling belongs to the rewards application boundary.

`workouts/KeyValueWorkoutRepository.ts` uses the same narrow AsyncStorage port with
a versioned two-slot snapshot and atomic commit pointer. Revision checks prevent
stale writes; corrupt/unsupported data is preserved and reported. Its explicit
recovery inspection never rolls back newer history automatically. See
[the workout persistence contract](../features/workouts/WORKOUT_DOMAIN.md).

Add backend/auth, food-provider, other local persistence, or watch transport adapters
when their consuming feature needs them. Keep external payloads and SDKs out of
pure domain/application rules. No generic repository base class or DI container.
