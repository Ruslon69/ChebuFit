import type { DailyWaterRecord, LocalDateKey } from '../domain/types';

export type WaterIssue = 'read' | 'write';
export type WaterDisplay = {
  day: LocalDateKey;
  record: DailyWaterRecord | null;
  issue: WaterIssue | null;
};

export function waterDisplayForDay(state: WaterDisplay | null, day: LocalDateKey): WaterDisplay {
  return state?.day === day ? state : { day, record: null, issue: null };
}

// Ignore late results after midnight. A failed operation can have reached
// storage. Only an authoritative read or successful write clears the warning.
export function waterDisplayResult(state: WaterDisplay | null, today: LocalDateKey, day: LocalDateKey,
  result: DailyWaterRecord | WaterIssue): WaterDisplay {
  const current = waterDisplayForDay(state, today);
  if (day !== today) return current;
  if (typeof result === 'string') return { ...current, issue: result };
  return result.localDate === day ? { day, record: result, issue: null } : current;
}
