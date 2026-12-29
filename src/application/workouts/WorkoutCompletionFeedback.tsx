import { useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { activeWorkoutUI, workoutCompletionRewards } from './workouts';
import { appConfig } from '../../shared/config/app';
import { tokens } from '../../shared/theme/tokens';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';

/** Route-supplied UI keeps reward orchestration outside the workout feature. */
export function WorkoutCompletionFeedback() {
  const workout = useSyncExternalStore(activeWorkoutUI.subscribe, activeWorkoutUI.getSnapshot);
  const rewards = useSyncExternalStore(workoutCompletionRewards.subscribe, workoutCompletionRewards.getSnapshot);
  const session = workout.active.session;
  const current = session?.status === 'completed' && (rewards.failed.includes(session.id) || rewards.saving.includes(session.id)) ? session.id : null;
  const id = current ?? rewards.failed[0] ?? rewards.saving[0];
  if (!id && !rewards.recoveryFailed) return null;
  const ru = appConfig.defaultLocale === 'ru', saving = id ? rewards.saving.includes(id) : false;
  return <Card><View style={{ gap: tokens.spacing.md }} testID="workout-reward-status">
    <AppText variant="bodySecondary" tone="textSecondary" accessibilityLiveRegion="polite">{saving
      ? ru ? 'Проверяем награду…' : 'Checking your reward…'
      : id ? (ru ? 'Тренировка сохранена. Не удалось подтвердить начисление.' : 'Your workout is saved. The reward could not be confirmed.')
        : (ru ? 'Не удалось проверить ожидающие награды.' : 'Could not check pending rewards.')}</AppText>
    {!saving && <Button label={ru ? 'Повторить начисление' : 'Retry reward'} variant="secondary" onPress={() => { if (id) void workoutCompletionRewards.retry(id); else void workoutCompletionRewards.recover(); }} testID="workout-reward-retry" />}
  </View></Card>;
}
