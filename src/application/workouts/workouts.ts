import { orangeWalletService } from '../rewards/orangeWallet';
import { createWorkoutCompletionRewards } from './WorkoutCompletionRewards';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { uuid } from 'expo';
import { createWorkoutService } from '../../features/workouts/application/WorkoutService';
import { createKeyValueWorkoutRepository } from '../../infrastructure/workouts/KeyValueWorkoutRepository';
import { createKeyValueWorkoutDraftRepository } from '../../infrastructure/workouts/KeyValueWorkoutDraftRepository';
import { exerciseCatalog } from './exerciseCatalog';
import { createActiveWorkoutController } from '../../features/workouts/application/ActiveWorkoutController';
import { createActiveWorkoutUIController } from '../../features/workouts/application/ActiveWorkoutUIController';
import { createActiveWorkoutRuntime } from '../../features/workouts/application/ActiveWorkoutRuntime';

/** Shared workout composition; importing it does not read or seed storage. */
const workoutMode = __DEV__ ? 'developmentDemo' : 'real';
export const workoutService = createWorkoutService(createKeyValueWorkoutRepository(AsyncStorage, workoutMode), exerciseCatalog, {
  now: () => new Date().toISOString(), nextId: () => uuid.v4(),
});

/** The application runtime explicitly restores the active workout on mount. */
export const activeWorkout = createActiveWorkoutController(workoutService, { now: () => new Date().toISOString(), nextId: () => uuid.v4() });
export const activeWorkoutUI = createActiveWorkoutUIController(activeWorkout, workoutService, {
  nextId: () => uuid.v4(), drafts: createKeyValueWorkoutDraftRepository(AsyncStorage, workoutMode),
});
export const activeWorkoutRuntime = createActiveWorkoutRuntime(activeWorkoutUI, { now: () => new Date().toISOString(), schedule: tick => { const timer = setInterval(tick, 1000); return () => clearInterval(timer); } });

/** The commit listener delivers live facts; the runtime recovers undelivered facts on launch. */
export const workoutCompletionRewards = createWorkoutCompletionRewards(orangeWalletService, workoutService);
workoutService.subscribeWorkoutCompletions(fact => { void workoutCompletionRewards.submit(fact); });
