// Platform-independent public contract for future template/session/Watch consumers.
export { muscles, equipmentTypes, filterEquipmentTypes, trackingTypes, exerciseGroups, muscleGroups, primaryExerciseGroup, matchesExerciseGroup, matchesEquipment, parseExerciseCatalogNumber, parseExerciseId, exerciseContent } from './domain/exercise';
export type { Exercise, ExerciseId, ExerciseCatalogNumber, ExerciseGroup, ExerciseMedia, ExerciseContent, ExerciseTrackingType, Muscle, Equipment } from './domain/exercise';
export type { ExerciseCatalogRepository, ExerciseCatalogQuery } from './application/ExerciseCatalogRepository';
export { createLocalExerciseCatalog } from './application/LocalExerciseCatalog';
export * from './domain/workout';
export * from './domain/workoutOperations';
export * from './domain/workoutExecution';
export * from './domain/restTimer';
export { createActiveWorkoutController } from './application/ActiveWorkoutController';
export type { ActiveWorkoutController, ActiveWorkoutSnapshot, CancellationRequest } from './application/ActiveWorkoutController';
export { createWorkoutService } from './application/WorkoutService';
export type { WorkoutService } from './application/WorkoutService';
export { decodeWorkoutState, initialWorkoutState, workoutSchemaVersion, workoutUnits } from './application/WorkoutRepository';
export type { WorkoutRepository, WorkoutStateV1, WorkoutMode } from './application/WorkoutRepository';
