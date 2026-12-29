import type { OrangeWalletService } from '../../features/rewards';
import type { WorkoutCompletionFact } from '../../features/workouts';

/** Only application composition supplies confirmed completion facts; this never reads workouts. */
export function rewardWorkoutCompleted(wallet: OrangeWalletService, fact: WorkoutCompletionFact, confirmNoCredit = false) {
  return wallet.processRewardEvents(snapshot => {
    const eventId = (type: string) => JSON.stringify(['workout-completed', fact.sessionId, type]);
    const completionId = eventId('workoutCompleted');
    const priorSource = snapshot.state.ledger.find(entry => entry.kind === 'credit'
      && (entry.grant.eventId === completionId || entry.grant.eventId === eventId('activeDayQualified')));
    // A replay cannot relabel an already rewarded source into another calendar day.
    const localDay = priorSource?.kind === 'credit' ? priorSource.grant.localDay : fact.localDay;
    const context = { localDay, occurredAt: fact.completedAt };
    const priorUseful = snapshot.state.ledger.find(entry => entry.kind === 'credit'
      && entry.grant.eventType !== 'welcomeReward' && entry.grant.eventType !== 'activeDayMilestone');
    return [
      { ...context, type: 'workoutCompleted', sourceId: fact.sessionId, eventId: completionId },
      { ...context, type: 'activeDayQualified', category: 'completedWorkout', sourceId: fact.sessionId, eventId: eventId('activeDayQualified') },
      { ...context, type: 'welcomeReward', qualifyingEventId: priorUseful?.kind === 'credit' ? priorUseful.grant.eventId : completionId, eventId: eventId('welcomeReward') },
    ];
  }, { confirmNoCredit });
}
