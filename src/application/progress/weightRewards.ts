import { createOrangeRewardNotice, type OrangeRewardNotice, type OrangeWalletService } from '../../features/rewards';
import type { createMeasurementService } from '../../features/progress/application/MeasurementService';

type Measurements = Pick<ReturnType<typeof createMeasurementService>, 'listPendingWeightLogs' | 'acknowledge'>;

// The wallet receives a dated fact, never a body value. Weight does not qualify an active day.
export function createWeightRecovery(service: Measurements, wallet: OrangeWalletService) {
  let tail = Promise.resolve(true);
  return (show: (notice: OrangeRewardNotice) => void) => {
    tail = tail.then(async () => {
      const pending = await service.listPendingWeightLogs();
      for (const log of pending) {
        const fact = { localDay: log.localDay, occurredAt: log.occurredAt };
        const sourceId = 'weight:' + log.localDay;
        const batch = await wallet.processRewardEvents(snapshot => {
          const prior = snapshot.state.ledger.find(entry => entry.kind === 'credit'
            && entry.grant.eventType !== 'welcomeReward' && entry.grant.eventType !== 'activeDayMilestone');
          return [
            { ...fact, type: 'weightLogged', sourceId, eventId: sourceId },
            { ...fact, type: 'welcomeReward', eventId: sourceId + ':welcome',
              qualifyingEventId: prior?.kind === 'credit' ? prior.grant.eventId : sourceId },
          ];
        }, { confirmNoCredit: true });
        if (!batch.ok || !batch.value.results.every(r => r.granted || r.reason === 'alreadyGranted' || r.reason === 'weeklyCapReached')) return false;
        await service.acknowledge(log);
        const notice = createOrangeRewardNotice(batch, sourceId);
        if (notice) {
          try { show(notice); } catch { /* A closed view must not block later credits. */ }
        }
      }
      return true;
    }).catch(() => false);
    return tail;
  };
}
