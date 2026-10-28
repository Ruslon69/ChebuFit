import { decodeWorkoutState, type WorkoutMode, type WorkoutRepository, type WorkoutStateV1 } from '../../features/workouts/application/WorkoutRepository';
import { failure, hasOnlyKeys, isMetricInteger, isRecord, success, type WorkoutResult } from '../../features/workouts/domain/workout';

/** Atomic per-key replacement; reuse one port instance for the same native store. */
export interface WorkoutKeyValueStorage { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> }
type Slot = 'a' | 'b';
type Position = Readonly<{ slot: Slot; revision: number }>;
type Head = Readonly<{ schemaVersion: 1; slot: Slot | null; revision: number; previous?: Position }>;
const tails = new Map<string, Promise<void>>();
// AsyncStorage may return cached values after a failed native write. A fresh
// adapter over the same port must not mistake cache readback for durable recovery.
const uncertainStores = new WeakMap<WorkoutKeyValueStorage, Set<string>>();
function parseHead(raw: string): WorkoutResult<Head> {
  let value: unknown; try { value = JSON.parse(raw); } catch { return failure('corruptData'); }
  if (!isRecord(value) || !isMetricInteger(value.schemaVersion) || value.schemaVersion < 1) return failure('corruptData');
  if (value.schemaVersion !== 1) return failure('unsupportedSchema');
  if (!hasOnlyKeys(value, ['schemaVersion', 'slot', 'revision', 'previous']) || !isMetricInteger(value.revision)
    || (value.revision === 0 ? value.slot !== null || value.previous !== undefined : !['a', 'b'].includes(value.slot as string))) return failure('corruptData');
  if (value.previous !== undefined && (!isRecord(value.previous) || !hasOnlyKeys(value.previous, ['slot', 'revision']) || !['a', 'b'].includes(value.previous.slot as string)
    || value.previous.slot === value.slot || !isMetricInteger(value.previous.revision) || value.previous.revision < 1 || value.previous.revision !== value.revision - 1)) return failure('corruptData');
  if ((value.revision === 1 && value.previous !== undefined) || (value.revision > 1 && value.previous === undefined)) return failure('corruptData');
  return success(value as Head);
}
export function createKeyValueWorkoutRepository(storage: WorkoutKeyValueStorage, mode: WorkoutMode): WorkoutRepository {
  const identity = `@chebufit/workouts/${mode}`, headKey = identity + '/head';
  let uncertain = uncertainStores.get(storage);
  if (!uncertain) { uncertain = new Set(); uncertainStores.set(storage, uncertain); }
  const blocked = uncertain;
  const serial = <T,>(operation: () => Promise<WorkoutResult<T>>): Promise<WorkoutResult<T>> => {
    const task = (tails.get(identity) ?? Promise.resolve()).then(operation).catch((): WorkoutResult<T> => failure('storageUnavailable'));
    tails.set(identity, task.then(() => undefined)); return task;
  };
  const slot = async (position: Position): Promise<WorkoutResult<WorkoutStateV1>> => {
    const raw = await storage.getItem(identity + '/' + position.slot); if (raw === null) return failure('corruptData');
    let value: unknown; try { value = JSON.parse(raw); } catch { return failure('corruptData'); }
    const decoded = decodeWorkoutState(value, mode); if (!decoded.ok) return decoded;
    return decoded.value.revision === position.revision ? decoded : failure('corruptData');
  };
  const read = async (): Promise<WorkoutResult<{ rawHead: string | null; head: Head; state: WorkoutStateV1 | null }>> => {
    if (blocked.has(identity)) return failure('writeUncertain');
    const rawHead = await storage.getItem(headKey);
    if (rawHead === null) {
      // An absent pointer with surviving snapshots is corruption, never a fresh empty store.
      const a = await storage.getItem(identity + '/a'), b = await storage.getItem(identity + '/b');
      return a !== null || b !== null ? failure('corruptData') : success({ rawHead, head: { schemaVersion: 1, slot: null, revision: 0 }, state: null });
    }
    const head = parseHead(rawHead); if (!head.ok) return head;
    if (head.value.slot === null) {
      // An initial marker may only have an uncommitted first snapshot in slot a.
      // It must not hide later history or incompatible staged data as an empty store.
      const a = await storage.getItem(identity + '/a'), b = await storage.getItem(identity + '/b');
      if (b !== null) return failure('corruptData');
      if (a !== null) { const staged = await slot({ slot: 'a', revision: 1 }); if (!staged.ok) return staged; }
      return success({ rawHead, head: head.value, state: null });
    }
    const state = await slot({ slot: head.value.slot, revision: head.value.revision }); if (!state.ok) return state;
    if (await storage.getItem(headKey) !== rawHead) return failure('conflict');
    return success({ rawHead, head: head.value, state: state.value });
  };
  return {
    identity, mode,
    load: () => serial(async () => { const current = await read(); return current.ok ? success(current.value.state) : current; }),
    save(state, expectedRevision) {
      const parsed = decodeWorkoutState(state, mode); // Snapshot caller data before entering the write queue.
      if (!parsed.ok) return Promise.resolve(parsed);
      if (!isMetricInteger(expectedRevision) || expectedRevision >= Number.MAX_SAFE_INTEGER || parsed.value.revision !== expectedRevision + 1) return Promise.resolve(failure('conflict'));
      return serial(async () => {
        const current = await read(); if (!current.ok) return current;
        if (current.value.head.revision !== expectedRevision) return failure('conflict');
        const head = current.value.head;
        // Durable empty marker makes an interrupted first write safely distinguishable from lost history.
        if (head.slot === null) await storage.setItem(headKey, JSON.stringify(head));
        const nextSlot: Slot = head.slot === 'a' ? 'b' : 'a';
        const serialized = JSON.stringify(parsed.value);
        await storage.setItem(identity + '/' + nextSlot, serialized);
        if (await storage.getItem(identity + '/' + nextSlot) !== serialized) return failure('storageUnavailable');
        const nextHead: Head = { schemaVersion: 1, slot: nextSlot, revision: parsed.value.revision,
          ...(head.slot !== null ? { previous: { slot: head.slot, revision: head.revision } } : {}) };
        const rawNext = JSON.stringify(nextHead);
        try { await storage.setItem(headKey, rawNext); }
        catch {
          // Seeing the new pointer in a cache does not prove its native write was durable.
          let observed: string | null; try { observed = await storage.getItem(headKey); } catch { blocked.add(identity); return failure('writeUncertain'); }
          if (observed === (current.value.rawHead ?? JSON.stringify(head))) return failure('storageUnavailable');
          blocked.add(identity); return failure('writeUncertain');
        }
        let observed: string | null; try { observed = await storage.getItem(headKey); } catch { blocked.add(identity); return failure('writeUncertain'); }
        if (observed !== rawNext) { blocked.add(identity); return failure('writeUncertain'); }
        return success(undefined);
      });
    },
    loadRecoveryCandidate: () => serial(async () => {
      const raw = await storage.getItem(headKey); if (raw === null) { const current = await read(); return current.ok ? success(null) : current; }
      const head = parseHead(raw); if (!head.ok) return head;
      if (!head.value.previous) return success(null);
      const candidate = await slot(head.value.previous); if (!candidate.ok) return candidate;
      if (await storage.getItem(headKey) !== raw) return failure('conflict');
      return success(candidate.value);
    }),
  };
}
