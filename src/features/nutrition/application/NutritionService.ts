import { mealPlanProgress, normalizeMealPlan } from '../domain/mealPlan';
import { isLocalDateKey } from '../../../shared/utils/localCalendar';
import type { DailyNutritionDiary, DailyNutritionView, FoodSnapshot, LocalDateKey, MealType, NutritionChange, NutritionDiaryEntry, NutritionEntryAdded, NutritionEntryId, NutritionResult, NutritionTargets } from '../domain/types';
import { calculateNutritionSummary, isMealType, isTargets, isText, isTimestamp, parseFoodSnapshot, quantityFromGrams } from '../domain/nutrition';
import { createDevelopmentDiary } from '../model/developmentSeed';
import type { NutritionRepository } from './NutritionRepository';
import { createInitialNutritionState, type NutritionAddAction, type NutritionStateV1, type PendingNutritionAddition } from './NutritionState';

type Listener = () => void;
type Scope = { tail: Promise<void>; listeners: Set<Listener> };
const scopes = new Map<string, Scope>();
function scopeFor(identity: string): Scope {
  let scope = scopes.get(identity);
  if (!scope) { scope = { tail: Promise.resolve(), listeners: new Set() }; scopes.set(identity, scope); }
  return scope;
}
export function createNutritionService(repository: NutritionRepository, options: { now: () => string; nextId: () => string; allowDevelopmentReset?: boolean }) {
  const scope = scopeFor(repository.identity);
  const serial = <T,>(operation: () => Promise<NutritionResult<T>>): Promise<NutritionResult<T>> => {
    const task = scope.tail.then(operation).catch((): NutritionResult<T> => ({ ok: false, error: 'storageUnavailable' }));
    scope.tail = task.then(() => undefined);
    return task;
  };
  const publish = () => { for (const listener of scope.listeners) { try { listener(); } catch { /* Subscriber isolation after commit. */ } } };
  const read = async (): Promise<NutritionResult<NutritionStateV1>> => {
    const loaded = await repository.load();
    return loaded.ok ? { ok: true, value: loaded.value ?? createInitialNutritionState(repository.mode) } : loaded;
  };
  const viewFor = (diary: DailyNutritionDiary, { targets, plannedMeals }: NutritionStateV1): NutritionResult<DailyNutritionView> => {
    const summary = calculateNutritionSummary(diary.entries, targets);
    const plan = plannedMeals?.length ? mealPlanProgress(diary, plannedMeals) : undefined;
    return summary.ok ? { ok: true, value: { diary, targets, summary: summary.value, ...(plan ? { plan } : {}) } } : summary;
  };
  const ensureDay = (state: NutritionStateV1, localDate: LocalDateKey): NutritionResult<{ state: NutritionStateV1; diary: DailyNutritionDiary; created: boolean }> => {
    if (!isLocalDateKey(localDate)) return { ok: false, error: 'invalidLocalDate' };
    const existing = state.diaries.find(diary => diary.localDate === localDate);
    if (existing) return { ok: true, value: { state, diary: existing, created: false } };
    const now = options.now();
    if (!isTimestamp(now)) return { ok: false, error: 'invalidTimestamp' };
    const pendingSeed = state.developmentSeed?.localDate === null ? state.developmentSeed : null;
    const diary: DailyNutritionDiary = pendingSeed ? createDevelopmentDiary(localDate, now) : { localDate, entries: [], createdAt: now, updatedAt: now };
    return { ok: true, value: { diary, created: true, state: { ...state,
      developmentSeed: pendingSeed ? { ...pendingSeed, localDate } : state.developmentSeed, diaries: [...state.diaries, diary] } } };
  };
  type Edit = (diary: DailyNutritionDiary, now: string, state: NutritionStateV1) => NutritionResult<{ entries: readonly NutritionDiaryEntry[]; entry: NutritionDiaryEntry | null; added: boolean }>;
  const mutate = (localDate: LocalDateKey, edit: Edit, action?: NutritionAddAction): Promise<NutritionResult<NutritionChange>> => serial(async () => {
    const loaded = await read();
    if (!loaded.ok) return loaded;
    const day = ensureDay(loaded.value, localDate);
    if (!day.ok) return day;
    const clock = options.now();
    if (!isTimestamp(clock)) return { ok: false, error: 'invalidTimestamp' };
    const now = Date.parse(clock) < Date.parse(day.value.diary.updatedAt) ? day.value.diary.updatedAt : clock;
    const changed = edit(day.value.diary, now, day.value.state);
    if (!changed.ok) return changed;
    const diary = { ...day.value.diary, entries: changed.value.entries, updatedAt: now };
    const view = viewFor(diary, day.value.state);
    if (!view.ok) return view;
    const { entry, added } = changed.value;
    // Capture completion in the same commit as the last missing meal. Later edits,
    // deletions and profile changes cannot create or erase an earned reward.
    const plan = view.value.plan;
    const completed = added && entry && action?.localDay === localDate && plan && !plan.missing.length
      && plan.meals.includes(entry.meal) && mealPlanProgress(day.value.diary, plan.meals).missing.includes(entry.meal);
    const fact: NutritionEntryAdded | null = added && entry ? {
      type: 'entryAdded', entryId: entry.id, localDate, meal: entry.meal, occurredAt: now,
      ...(completed ? { completedPlan: true as const } : {}),
    } : null;
    const state = { ...day.value.state, diaries: day.value.state.diaries.map(item => item.localDate === localDate ? diary : item) };
    if (fact && action) state.pendingAdditions = [...(state.pendingAdditions ?? []), { fact, action }];
    const saved = await repository.save(state);
    if (!saved.ok) return saved;
    publish();
    return { ok: true, value: { entry, view: view.value, fact } };
  });
  const editEntry = (localDate: LocalDateKey, id: NutritionEntryId, update: (entry: NutritionDiaryEntry, now: string) => NutritionDiaryEntry | null) => mutate(localDate, (diary, now) => {
    if (!isText(id)) return { ok: false, error: 'invalidEntryId' };
    const original = diary.entries.find(entry => entry.id === id);
    if (!original) return { ok: false, error: 'entryNotFound' };
    const entry = update(original, now);
    return { ok: true, value: { entry, added: false, entries: diary.entries.flatMap(item => item.id === id ? entry ? [entry] : [] : [item]) } };
  });
  return {
    subscribe(listener: Listener) { scope.listeners.add(listener); return () => { scope.listeners.delete(listener); }; },
    listPendingAdditions(): Promise<NutritionResult<readonly PendingNutritionAddition[]>> {
      return serial(async () => {
        const loaded = await read();
        if (!loaded.ok) return loaded;
        const pending = loaded.value.pendingAdditions ?? [];
        if (pending.length > 0) {
          // A failed native write can leave a newer value in AsyncStorage's cache.
          const confirmed = await repository.save(loaded.value);
          if (!confirmed.ok) return confirmed;
        }
        return { ok: true, value: pending };
      });
    },
    acknowledgeAddition(addition: PendingNutritionAddition): Promise<NutritionResult<void>> {
      return serial(async () => {
        const loaded = await read();
        if (!loaded.ok) return loaded;
        const pending = loaded.value.pendingAdditions ?? [];
        const remaining = pending.filter(item => item.fact.type !== addition.fact.type || item.fact.entryId !== addition.fact.entryId
          || item.fact.localDate !== addition.fact.localDate || item.fact.meal !== addition.fact.meal
          || item.fact.completedPlan !== addition.fact.completedPlan
          || item.fact.occurredAt !== addition.fact.occurredAt || item.action.localDay !== addition.action.localDay
          || item.action.occurredAt !== addition.action.occurredAt);
        if (remaining.length === pending.length) return { ok: true, value: undefined };
        return repository.save({ ...loaded.value, pendingAdditions: remaining });
      });
    },
    getDay(localDate: LocalDateKey, settings: { readOnly?: boolean } = {}): Promise<NutritionResult<DailyNutritionView>> {
      return serial(async () => {
        const loaded = await read();
        if (!loaded.ok) return loaded;
        if (!isLocalDateKey(localDate)) return { ok: false, error: 'invalidLocalDate' };
        if (settings.readOnly && !loaded.value.diaries.some(diary => diary.localDate === localDate)) {
          const now = options.now();
          if (!isTimestamp(now)) return { ok: false, error: 'invalidTimestamp' };
          return viewFor({ localDate, entries: [], createdAt: now, updatedAt: now }, loaded.value);
        }
        const day = ensureDay(loaded.value, localDate);
        if (!day.ok) return day;
        const view = viewFor(day.value.diary, day.value.state);
        if (!view.ok) return view;
        if (day.value.created) { const saved = await repository.save(day.value.state); if (!saved.ok) return saved; }
        // Reads and seed creation never produce user-add facts or change notifications.
        return view;
      });
    },
    addEntry(input: { localDate: LocalDateKey; meal: MealType; food: FoodSnapshot; quantityGrams: number }, action?: NutritionAddAction): Promise<NutritionResult<NutritionChange>> {
      // Capture the snapshot now, before a pending queue operation can mutate its source.
      const food = parseFoodSnapshot(input.food), quantity = quantityFromGrams(input.quantityGrams);
      if (!food.ok) return Promise.resolve(food);
      if (!quantity.ok) return Promise.resolve(quantity);
      if (!isMealType(input.meal)) return Promise.resolve({ ok: false, error: 'invalidMeal' });
      if (action && !isLocalDateKey(action.localDay)) return Promise.resolve({ ok: false, error: 'invalidLocalDate' });
      if (action && !isTimestamp(action.occurredAt)) return Promise.resolve({ ok: false, error: 'invalidTimestamp' });
      const capturedAction = action ? { localDay: action.localDay, occurredAt: action.occurredAt } : undefined;
      const { localDate, meal } = input;
      return mutate(localDate, (diary, now, state) => {
        const id = options.nextId();
        if (!isText(id)) return { ok: false, error: 'invalidEntryId' };
        if (state.diaries.some(item => item.entries.some(entry => entry.id === id)) || state.pendingAdditions?.some(item => item.fact.entryId === id)) return { ok: false, error: 'duplicateEntryId' };
        const entry: NutritionDiaryEntry = { id: id as NutritionEntryId, localDate, meal, food: food.value, quantity: quantity.value, createdAt: now, updatedAt: now };
        return { ok: true, value: { entry, entries: [...diary.entries, entry], added: true } };
      }, capturedAction);
    },
    updateEntryDetails(localDate: LocalDateKey, id: NutritionEntryId, input: { quantityGrams: number; meal: MealType }): Promise<NutritionResult<NutritionChange>> {
      const quantity = quantityFromGrams(input.quantityGrams), meal = input.meal;
      if (!quantity.ok) return Promise.resolve(quantity);
      if (!isMealType(meal)) return Promise.resolve({ ok: false, error: 'invalidMeal' });
      // One queue operation and one save: quantity and meal commit together.
      return editEntry(localDate, id, (entry, now) => ({ ...entry, quantity: quantity.value, meal, updatedAt: now }));
    },
    updateEntryQuantity(localDate: LocalDateKey, id: NutritionEntryId, grams: number): Promise<NutritionResult<NutritionChange>> {
      const quantity = quantityFromGrams(grams);
      return quantity.ok ? editEntry(localDate, id, (entry, now) => ({ ...entry, quantity: quantity.value, updatedAt: now })) : Promise.resolve(quantity);
    },
    moveEntry(localDate: LocalDateKey, id: NutritionEntryId, meal: MealType): Promise<NutritionResult<NutritionChange>> {
      return isMealType(meal) ? editEntry(localDate, id, (entry, now) => ({ ...entry, meal, updatedAt: now })) : Promise.resolve({ ok: false, error: 'invalidMeal' });
    },
    deleteEntry: (localDate: LocalDateKey, id: NutritionEntryId) => editEntry(localDate, id, () => null),
    getPlannedMeals(): Promise<NutritionResult<readonly MealType[]>> {
      return serial(async () => {
        const loaded = await read();
        return loaded.ok ? { ok: true, value: loaded.value.plannedMeals ?? [] } : loaded;
      });
    },
    setPlannedMeals(input: readonly MealType[]): Promise<NutritionResult<readonly MealType[]>> {
      const plannedMeals = normalizeMealPlan(input);
      if (!plannedMeals) return Promise.resolve({ ok: false, error: 'invalidMeal' });
      return serial(async () => {
        const loaded = await read();
        if (!loaded.ok) return loaded;
        const saved = await repository.save({ ...loaded.value, plannedMeals });
        if (!saved.ok) return saved;
        publish();
        return { ok: true, value: plannedMeals };
      });
    },
    getTargets(): Promise<NutritionResult<NutritionTargets>> { return serial(async () => { const loaded = await read(); return loaded.ok ? { ok: true, value: loaded.value.targets } : loaded; }); },
    setTargets(targets: NutritionTargets): Promise<NutritionResult<NutritionTargets>> {
      if (!isTargets(targets)) return Promise.resolve({ ok: false, error: 'invalidTargets' });
      const snapshot = { energyCentiKcal: targets.energyCentiKcal, proteinMg: targets.proteinMg, fatMg: targets.fatMg, carbsMg: targets.carbsMg };
      return serial(async () => {
        const loaded = await read(); if (!loaded.ok) return loaded;
        const saved = await repository.save({ ...loaded.value, targets: snapshot });
        if (!saved.ok) return saved;
        publish(); return { ok: true, value: snapshot };
      });
    },
    getHistory(from: LocalDateKey, through: LocalDateKey): Promise<NutritionResult<readonly DailyNutritionDiary[]>> {
      return serial(async () => {
        if (!isLocalDateKey(from) || !isLocalDateKey(through) || from > through) return { ok: false, error: 'invalidLocalDate' };
        const loaded = await read();
        return loaded.ok ? { ok: true, value: loaded.value.diaries.filter(diary => diary.localDate >= from && diary.localDate <= through).sort((a, b) => a.localDate.localeCompare(b.localDate)) } : loaded;
      });
    },
    resetForDevelopment(localDate: LocalDateKey): Promise<NutritionResult<DailyNutritionView>> {
      if (!options.allowDevelopmentReset || repository.mode !== 'developmentDemo') return Promise.resolve({ ok: false, error: 'resetDisabled' });
      return serial(async () => {
        const day = ensureDay(createInitialNutritionState('developmentDemo'), localDate);
        if (!day.ok) return day;
        const view = viewFor(day.value.diary, day.value.state);
        if (!view.ok) return view;
        const saved = await repository.save(day.value.state);
        if (!saved.ok) return saved;
        publish(); return view;
      });
    },
  };
}
export type NutritionService = ReturnType<typeof createNutritionService>;
