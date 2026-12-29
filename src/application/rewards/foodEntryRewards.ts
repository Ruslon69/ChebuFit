import { createOrangeRewardNotice, type OrangeRewardNotice, type OrangeWalletService } from '../../features/rewards';
import type { NutritionEntryAdded, NutritionService, PendingNutritionAddition } from '../../features/nutrition';
import type { LocalRewardContext } from './localRewardContext';

/** Called only for a persisted real Add. Diary date and the local day of the action are distinct. */
export function rewardFoodEntryAdded(wallet: OrangeWalletService, fact: NutritionEntryAdded, context: LocalRewardContext, confirmNoCredit = false) {
  return wallet.processRewardEvents(snapshot => {
    const eventId = (type: string) => JSON.stringify(['food-entry', fact.entryId, type]);
    const mealEventId = eventId('mealLogged');
    const prior = snapshot.state.ledger.find(entry => entry.kind === 'credit'
      && entry.grant.eventType !== 'welcomeReward' && entry.grant.eventType !== 'activeDayMilestone');
    return [
      { ...context, type: 'mealLogged', sourceId: fact.entryId, eventId: mealEventId },
      ...(fact.completedPlan && fact.localDate === context.localDay ? [{
        ...context, type: 'plannedMealsCompleted' as const, sourceId: fact.entryId, eventId: eventId('plannedMealsCompleted'),
      }] : []),
      { ...context, type: 'activeDayQualified', category: 'foodTracking', sourceId: fact.entryId, eventId: eventId('activeDayQualified') },
      { ...context, type: 'welcomeReward', qualifyingEventId: prior?.kind === 'credit' ? prior.grant.eventId : mealEventId, eventId: eventId('welcomeReward') },
    ];
  }, { confirmNoCredit });
}

type PendingFoodAdditions = Pick<NutritionService, 'listPendingAdditions' | 'acknowledgeAddition'>;

export async function deliverFoodEntryReward(wallet: OrangeWalletService, nutrition: PendingFoodAdditions, addition: PendingNutritionAddition) {
  const reward = await rewardFoodEntryAdded(wallet, addition.fact, addition.action, true);
  const settled = reward.ok && reward.value.results.every(result =>
    result.granted || result.reason === 'alreadyGranted' || result.reason === 'dailyCapReached');
  let acknowledged = false;
  if (settled) {
    try { acknowledged = (await nutrition.acknowledgeAddition(addition)).ok; }
    catch { /* A confirmed credit remains safe to replay after an acknowledgement failure. */ }
  }
  return { reward, acknowledged };
}

export function createFoodEntryRewardRecovery(nutrition: PendingFoodAdditions, wallet: OrangeWalletService) {
  let tail = Promise.resolve(true);
  return (show: (notice: OrangeRewardNotice) => void): Promise<boolean> => {
    tail = tail.then(async () => {
      const pending = await nutrition.listPendingAdditions();
      if (!pending.ok) return false;
      let recovered = true;
      for (const addition of pending.value) {
        const delivery = await deliverFoodEntryReward(wallet, nutrition, addition);
        if (!delivery.acknowledged) recovered = false;
        const notice = createOrangeRewardNotice(delivery.reward, `food:${addition.fact.entryId}`);
        if (notice) {
          try { show(notice); } catch { /* Feedback cannot interrupt delivery. */ }
        }
      }
      return recovered;
    }).catch(() => false);
    return tail;
  };
}
