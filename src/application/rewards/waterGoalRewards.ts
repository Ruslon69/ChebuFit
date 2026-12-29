import { createOrangeRewardNotice, type OrangeRewardNotice, type OrangeWalletService } from '../../features/rewards';
import type { WaterService } from '../../features/water';
import type { LocalRewardContext } from './localRewardContext';

/** An already-qualified water fact. Ordered grants commit in one wallet save. */
export function rewardWaterGoalReached(wallet: OrangeWalletService, context: LocalRewardContext, confirmNoCredit = false) {
  return wallet.processRewardEvents(snapshot => {
    const eventId = (type: string) => JSON.stringify(['water-goal', context.localDay, type]);
    const waterEventId = eventId('waterGoalCompleted');
    const priorUsefulGrant = snapshot.state.ledger.find(entry => entry.kind === 'credit'
      && entry.grant.eventType !== 'welcomeReward' && entry.grant.eventType !== 'activeDayMilestone');
    const qualifyingEventId = priorUsefulGrant?.kind === 'credit' ? priorUsefulGrant.grant.eventId : waterEventId;
    return [
      { ...context, type: 'waterGoalCompleted', eventId: waterEventId },
      { ...context, type: 'activeDayQualified', category: 'waterTracking', sourceId: `water-goal:${context.localDay}`, eventId: eventId('activeDayQualified') },
      { ...context, type: 'welcomeReward', qualifyingEventId, eventId: eventId('welcomeReward') },
    ];
  }, { confirmNoCredit });
}

type PendingWaterGoals = Pick<WaterService, 'listPendingGoalCrossings' | 'acknowledgeGoalCrossing'>;

export function createWaterGoalRewardRecovery(water: PendingWaterGoals, wallet: OrangeWalletService) {
  let tail = Promise.resolve(true);
  return (show: (notice: OrangeRewardNotice) => void): Promise<boolean> => {
    // Queue another pass if a new crossing is committed during a recovery.
    tail = tail.then(async () => {
      const pending = await water.listPendingGoalCrossings();
      if (!pending.ok) return false;
      let recovered = true;
      for (const fact of pending.value) {
        const batch = await rewardWaterGoalReached(wallet, fact, true);
        if (!batch.ok) { recovered = false; continue; }
        const settled = batch.value.results.every(result =>
          result.granted || result.reason === 'alreadyGranted' || result.reason === 'dailyCapReached');
        if (!settled || !(await water.acknowledgeGoalCrossing(fact)).ok) recovered = false;
        const notice = createOrangeRewardNotice(batch, `water:${fact.localDay}`);
        if (notice) {
          try { show(notice); } catch { /* Feedback cannot interrupt delivery. */ }
        }
      }
      return recovered;
    }).catch(() => false);
    return tail;
  };
}
