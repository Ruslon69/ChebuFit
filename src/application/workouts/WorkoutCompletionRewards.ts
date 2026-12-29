import { createOrangeRewardNotice, type OrangeRewardNotice, type OrangeWalletService } from '../../features/rewards';
import { parseWorkoutCompletionFact, type WorkoutCompletionFact, type WorkoutService } from '../../features/workouts';
import { rewardWorkoutCompleted } from '../rewards/workoutCompletionRewards';

type Outcome = Readonly<{ status: 'processed'; amount: number }> | Readonly<{ status: 'failed' | 'ignored' }>;
type Job = { fact: WorkoutCompletionFact; status: 'saving' | 'failed' | 'confirmed' | 'done'; pending: Promise<Outcome> | null };
type CompletionPort = Pick<WorkoutService, 'listPendingWorkoutCompletions' | 'acknowledgeWorkoutCompletion'>;
export type WorkoutCompletionRewardState = Readonly<{ saving: readonly string[]; failed: readonly string[]; recoveryFailed: boolean }>;

/** Delivers persisted completion facts independently of the workout result UI. */
export function createWorkoutCompletionRewards(wallet: OrangeWalletService, completions: CompletionPort) {
  const jobs = new Map<string, Job>(), listeners = new Set<() => void>(), notices = new Set<(notice: OrangeRewardNotice) => void>();
  let recovery: Promise<void> | null = null, recoveryFailed = false;
  let state: WorkoutCompletionRewardState = Object.freeze({ saving: Object.freeze([]), failed: Object.freeze([]), recoveryFailed });
  const publish = () => {
    state = Object.freeze({
      saving: Object.freeze([...jobs].filter(([, job]) => job.status === 'saving').map(([id]) => id)),
      failed: Object.freeze([...jobs].filter(([, job]) => job.status === 'failed').map(([id]) => id)),
      recoveryFailed,
    });
    for (const listener of listeners) { try { listener(); } catch { /* Observers cannot invalidate saved rewards. */ } }
  };
  const send = (job: Job): Promise<Outcome> => {
    if (job.pending) return job.pending;
    if (job.status === 'done') return Promise.resolve({ status: 'processed', amount: 0 });
    const needsCredit = job.status !== 'confirmed';
    if (needsCredit) job.status = 'saving';
    job.pending = Promise.resolve().then(async (): Promise<Outcome> => {
      let amount = 0;
      try {
        if (needsCredit) {
          const batch = await rewardWorkoutCompleted(wallet, job.fact, true);
          if (!batch.ok) { job.status = 'failed'; return { status: 'failed' }; }
          const notice = createOrangeRewardNotice(batch, `workout:${job.fact.sessionId}`);
          if (notice) for (const listener of notices) { try { listener(notice); } catch { /* Feedback is optional. */ } }
          // Unexpected rule or balance failures are not terminal delivery decisions.
          if (batch.value.results.some(result => !result.granted && result.reason !== 'alreadyGranted' && result.reason !== 'dailyCapReached')) {
            job.status = 'failed'; return { status: 'failed' };
          }
          amount = batch.value.amount;
          job.status = 'confirmed';
        }
        // Failure here leaves the fact on disk; on the next recovery it is safe to
        // replay. A confirmed credit must not look like a failed wallet operation.
        try { if ((await completions.acknowledgeWorkoutCompletion(job.fact)).ok) job.status = 'done'; }
        catch { /* Retry acknowledgement on the next recovery. */ }
        return { status: 'processed', amount };
      } catch { job.status = 'failed'; return { status: 'failed' }; }
      finally { job.pending = null; publish(); }
    });
    publish();
    return job.pending;
  };
  const submit = (input: WorkoutCompletionFact): Promise<Outcome> => {
    const parsed = parseWorkoutCompletionFact(input);
    if (!parsed.ok) return Promise.resolve({ status: 'ignored' });
    const fact = parsed.value;
    let job = jobs.get(fact.sessionId);
    if (job && (job.fact.completedAt !== fact.completedAt || job.fact.localDay !== fact.localDay)) return Promise.resolve({ status: 'ignored' });
    if (!job) { job = { fact, status: 'failed', pending: null }; jobs.set(fact.sessionId, job); }
    return send(job);
  };
  const recover = (): Promise<void> => {
    if (recovery) return recovery;
    recovery = Promise.resolve().then(async () => {
      try {
        const pending = await completions.listPendingWorkoutCompletions();
        recoveryFailed = !pending.ok; publish();
        if (pending.ok) for (const fact of pending.value) await submit(fact);
      } catch { recoveryFailed = true; publish(); }
    }).finally(() => { recovery = null; });
    return recovery;
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    subscribeNotices(listener: (notice: OrangeRewardNotice) => void) { notices.add(listener); return () => { notices.delete(listener); }; },
    submit, recover,
    retry(sessionId: string) { const job = jobs.get(sessionId); return job ? send(job) : Promise.resolve<Outcome>({ status: 'ignored' }); },
  };
}
