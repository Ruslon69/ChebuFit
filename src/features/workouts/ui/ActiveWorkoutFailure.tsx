import { workoutText } from '../model/workoutText';
import { View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { tokens as t } from '../../../shared/theme/tokens';
import type { ActiveWorkoutUIState } from '../application/ActiveWorkoutUIController';
import { activeWorkoutError } from '../model/activeWorkoutPresentation';
import { WorkoutError } from './WorkoutFeedback';
export function ActiveWorkoutFailure({ state, onRetry, onReload }: { state: ActiveWorkoutUIState; onRetry: () => void; onReload: () => void }) {
  const error = state.active.blocked ? state.active.failure : state.failure ?? state.active.failure;
  if (!error) return null;
  const busy = state.actionBusy || state.active.busy;
  return <View style={{ gap: t.spacing.sm }} testID="active-workout-failure"><WorkoutError message={activeWorkoutError(error)} />
    {!state.active.blocked && error.error !== 'corruptData' && error.error !== 'unsupportedSchema' && <>
      {error.error !== 'conflict' && <Button label={workoutText("Повторить")} variant="secondary" disabled={busy} onPress={onRetry} testID="active-retry" />}
      <Button label={workoutText("Обновить данные")} variant="ghost" disabled={busy} onPress={onReload} testID="active-reload" />
    </>}
  </View>;
}
