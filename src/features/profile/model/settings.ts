import type { NutritionTargets } from '../../nutrition';
import type { AppLocale } from '../../../shared/i18n/messages';
import { parseScaledDecimal } from '../../../shared/utils/scaledDecimal';
import { normalizeDisplayName, type Profile } from '../application/ProfileService';

export type SettingValue<T> = Readonly<{ status: 'loading' | 'error'; value: null }> | Readonly<{ status: 'ready'; value: T }>;
export type ProfileFieldId = 'name' | 'water' | 'energy' | 'protein' | 'fat' | 'carbs';
export type SettingDraft = Partial<Record<ProfileFieldId, string>>;
export type SettingErrors = Partial<Record<ProfileFieldId, true>>;
export type ValidSetting<T> = Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; errors: SettingErrors }>;

function numberDraft(value: number, places: number, locale: AppLocale): string {
  const digits = String(value).padStart(places + 1, '0');
  const whole = digits.slice(0, -places), fraction = digits.slice(-places).replace(/0+$/, '');
  return whole + (fraction ? (locale === 'ru' ? ',' : '.') + fraction : '');
}

export const nameDraft = (profile: Profile): SettingDraft => ({ name: profile.displayName ?? '' });
export const waterGoalDraft = (goalMl: number, locale: AppLocale): SettingDraft => ({ water: numberDraft(goalMl, 3, locale) });
export const nutritionGoalsDraft = (targets: NutritionTargets, locale: AppLocale): SettingDraft => ({
  energy: numberDraft(targets.energyCentiKcal, 2, locale),
  protein: numberDraft(targets.proteinMg, 3, locale),
  fat: numberDraft(targets.fatMg, 3, locale),
  carbs: numberDraft(targets.carbsMg, 3, locale),
});

export function validateNameDraft(draft: SettingDraft): ValidSetting<Profile> {
  const parsed = normalizeDisplayName(draft.name ?? '');
  return parsed.ok ? { ok: true, value: { displayName: parsed.value } } : { ok: false, errors: { name: true } };
}

export function validateWaterGoalDraft(draft: SettingDraft): ValidSetting<number> {
  const goalMl = parseScaledDecimal(draft.water ?? '', 3, Number.MAX_SAFE_INTEGER, 20);
  return goalMl !== null && goalMl > 0 ? { ok: true, value: goalMl } : { ok: false, errors: { water: true } };
}

export function validateNutritionGoalsDraft(draft: SettingDraft): ValidSetting<NutritionTargets> {
  const energyCentiKcal = parseScaledDecimal(draft.energy ?? '', 2, Number.MAX_SAFE_INTEGER, 20);
  const proteinMg = parseScaledDecimal(draft.protein ?? '', 3, Number.MAX_SAFE_INTEGER, 20);
  const fatMg = parseScaledDecimal(draft.fat ?? '', 3, Number.MAX_SAFE_INTEGER, 20);
  const carbsMg = parseScaledDecimal(draft.carbs ?? '', 3, Number.MAX_SAFE_INTEGER, 20);
  const errors: SettingErrors = {};
  if (energyCentiKcal === null || energyCentiKcal === 0) errors.energy = true;
  if (proteinMg === null) errors.protein = true;
  if (fatMg === null) errors.fat = true;
  if (carbsMg === null) errors.carbs = true;
  if (energyCentiKcal === null || energyCentiKcal === 0 || proteinMg === null || fatMg === null || carbsMg === null) return { ok: false, errors };
  return { ok: true, value: { energyCentiKcal, proteinMg, fatMg, carbsMg } };
}
