import { getLocalDateKey, isLocalDateKey, type LocalDateKey } from '../../../shared/utils/localCalendar';
import { isMetric, type Reading } from '../model/measurements';

export type WeightLog = Readonly<{ localDay: LocalDateKey; occurredAt: string }>;
export type MeasurementState = Readonly<{
  schemaVersion: 1;
  readings: readonly Reading[];
  pending: readonly WeightLog[];
}>;
export type MeasurementRepository = {
  load(): Promise<MeasurementState>;
  save(state: MeasurementState): Promise<void>;
};

function validate(state: MeasurementState) {
  if (state.schemaVersion !== 1 || !Array.isArray(state.readings) || !Array.isArray(state.pending)) throw Error('schema');
  const keys = new Set<string>();
  for (const row of state.readings) {
    const key = row.metric + '/' + row.day;
    if (!isMetric(row.metric) || !isLocalDateKey(row.day) || !Number.isSafeInteger(row.value) || row.value <= 0 || keys.has(key)) throw Error('reading');
    keys.add(key);
  }
  const pendingDays = new Set<string>();
  for (const log of state.pending) {
    if (!isLocalDateKey(log.localDay) || pendingDays.has(log.localDay) || typeof log.occurredAt !== 'string'
      || new Date(log.occurredAt).toISOString() !== log.occurredAt) throw Error('pending');
    pendingDays.add(log.localDay);
  }
  return state;
}

export function createMeasurementService(repository: MeasurementRepository, now = () => new Date()) {
  let tail = Promise.resolve();
  const listeners = new Set<() => void>();
  const load = () => repository.load().then(validate);
  function serial<T>(work: () => Promise<T>) {
    const task = tail.then(work);
    tail = task.then(() => undefined, () => undefined);
    return task;
  }
  return {
    subscribe(callback: () => void) {
      listeners.add(callback);
      return () => { listeners.delete(callback); };
    },
    read: () => serial(load),
    listPendingWeightLogs: () => serial(async () => {
      const state = await load();
      // As with water and meals, AsyncStorage may return a cached, rejected write.
      // Confirm the exact snapshot before crediting, in the same queue as edits.
      if (state.pending.length) await repository.save(state);
      return state.pending;
    }),
    // A stale form must not silently overwrite a newer entry for the same metric and day.
    change(row: Reading, expected: number | null, remove = false) {
      const instant = now();
      const today = getLocalDateKey(instant);
      return serial(async () => {
        if (!isMetric(row.metric) || !isLocalDateKey(row.day) || row.day > today
          || !Number.isSafeInteger(row.value) || row.value <= 0) throw Error('invalid');
        const state = await load();
        const matches = (item: Reading) => item.metric === row.metric && item.day === row.day;
        const previous = state.readings.find(matches);
        if ((previous?.value ?? null) !== expected || (remove && !previous)) return 'conflict' as const;
        const readings = state.readings.filter(item => !matches(item));
        if (!remove) readings.push({ ...row });
        const eligible = !remove && !previous && row.metric === 'weight' && row.day === today
          && !state.pending.some(log => log.localDay === today);
        const pending = eligible ? [...state.pending, { localDay: today, occurredAt: instant.toISOString() }] : state.pending;
        await repository.save({ ...state, readings, pending });
        for (const listener of listeners) {
          try { listener(); } catch { /* The write already succeeded. */ }
        }
        return 'saved' as const;
      });
    },
    acknowledge(log: WeightLog) {
      return serial(async () => {
        const state = await load();
        const pending = state.pending.filter(p => p.localDay !== log.localDay || p.occurredAt !== log.occurredAt);
        if (pending.length !== state.pending.length) await repository.save({ ...state, pending });
      });
    },
  };
}
