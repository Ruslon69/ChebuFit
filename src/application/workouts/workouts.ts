import AsyncStorage from '@react-native-async-storage/async-storage';
import { uuid } from 'expo';
import { createWorkoutService } from '../../features/workouts/application/WorkoutService';
import { createKeyValueWorkoutRepository } from '../../infrastructure/workouts/KeyValueWorkoutRepository';
import { exerciseCatalog } from './exerciseCatalog';

/** Ready for future workout editors/loggers; importing it does not read or seed storage. */
export const workoutService = createWorkoutService(createKeyValueWorkoutRepository(AsyncStorage, __DEV__ ? 'developmentDemo' : 'real'), exerciseCatalog, {
  now: () => new Date().toISOString(), nextId: () => uuid.v4(),
});
