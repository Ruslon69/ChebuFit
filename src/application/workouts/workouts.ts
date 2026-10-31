import AsyncStorage from '@react-native-async-storage/async-storage';
import { uuid } from 'expo';
import { createWorkoutService } from '../../features/workouts/application/WorkoutService';
import { createKeyValueWorkoutRepository } from '../../infrastructure/workouts/KeyValueWorkoutRepository';
import { exerciseCatalog } from './exerciseCatalog';
import { createActiveWorkoutController } from '../../features/workouts/application/ActiveWorkoutController';
import { createActiveWorkoutUIController } from '../../features/workouts/application/ActiveWorkoutUIController';
import { createActiveWorkoutRuntime } from '../../features/workouts/application/ActiveWorkoutRuntime';

/** Ready for future workout editors/loggers; importing it does not read or seed storage. */
export const workoutService = createWorkoutService(createKeyValueWorkoutRepository(AsyncStorage, __DEV__ ? 'developmentDemo' : 'real'), exerciseCatalog, {
  now: () => new Date().toISOString(), nextId: () => uuid.v4(),
});

/** Foundation only; future active-workout UI explicitly restores on mount. */
export const activeWorkout = createActiveWorkoutController(workoutService, { now: () => new Date().toISOString(), nextId: () => uuid.v4() });
export const activeWorkoutUI = createActiveWorkoutUIController(activeWorkout, workoutService, { nextId: () => uuid.v4() });
export const activeWorkoutRuntime = createActiveWorkoutRuntime(activeWorkoutUI, { now: () => new Date().toISOString(), schedule: tick => { const timer = setInterval(tick, 1000); return () => clearInterval(timer); } });
