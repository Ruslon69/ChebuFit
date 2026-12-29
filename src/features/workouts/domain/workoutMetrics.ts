import { failure, success, type CompletedSet, type WorkoutResult } from './workout';

/** Exact decimal integer strings keep large aggregates JSON-safe without rounding. */
export type RecordedExternalLoadVolume = Readonly<{
  kind: 'recordedExternalLoad'; unit: 'gram-repetitions'; gramRepetitions: string | null;
  contributingSets: number; setsWithoutRecordedWeight: number; nonRepetitionSets: number;
  totalPhysicalTrainingVolumeAvailable: false;
}>;

/** Internal projections consume sets from validated sessions, never planned/skipped slots. */
export function recordedExternalLoadVolume(sets: readonly CompletedSet[]): RecordedExternalLoadVolume {
  let total = 0n, contributingSets = 0, setsWithoutRecordedWeight = 0, nonRepetitionSets = 0;
  for (const set of sets) {
    if (set.reps === undefined) nonRepetitionSets++;
    else if (set.weight === undefined) setsWithoutRecordedWeight++;
    else { total += BigInt(set.weight) * BigInt(set.reps); contributingSets++; }
  }
  return { kind: 'recordedExternalLoad', unit: 'gram-repetitions', gramRepetitions: contributingSets ? total.toString() : null,
    contributingSets, setsWithoutRecordedWeight, nonRepetitionSets, totalPhysicalTrainingVolumeAvailable: false };
}

export function exactMetricSum(values: readonly (number | undefined)[]): string | null {
  const recorded = values.filter((value): value is number => value !== undefined);
  return recorded.length ? recorded.reduce((total, value) => total + BigInt(value), 0n).toString() : null;
}

/** Grams × repetitions -> kilograms × repetitions, with no floating-point math. */
export function formatRecordedExternalLoadVolume(gramRepetitions: string): WorkoutResult<string> {
  if (typeof gramRepetitions !== 'string' || gramRepetitions.length > 64 || !/^(0|[1-9]\d*)$/.test(gramRepetitions)) return failure('invalidValue', 'gramRepetitions');
  const value = BigInt(gramRepetitions), fraction = (value % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
  return success((value / 1000n).toString() + (fraction ? '.' + fraction : ''));
}
