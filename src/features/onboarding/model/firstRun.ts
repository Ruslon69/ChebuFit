import type { NutritionService } from '../../nutrition';
import type { createProfileService } from '../../profile';
import type { WaterService } from '../../water';
import type { AppLocale } from '../../../shared/i18n/messages';
import {
  nameDraft, nutritionGoalsDraft, waterGoalDraft, validateNameDraft, validateNutritionGoalsDraft,
  validateWaterGoalDraft, type SettingDraft, type SettingErrors,
} from '../../profile/model/settings';

export type SetupState = { status: 'ready' | 'error' } | { status: 'setup'; draft: SettingDraft };
type Progress = { needsSetup(): Promise<boolean>; beginSave(): Promise<void>; finish(): Promise<void> };
type Services = {
  profile: Pick<ReturnType<typeof createProfileService>, 'getProfile' | 'setDisplayName'>;
  water: Pick<WaterService, 'getDefaultGoal' | 'setDefaultGoal'>;
  nutrition: Pick<NutritionService, 'getTargets' | 'setTargets'>;
};
type Outcome = { ok: true } | { ok: false; errors?: SettingErrors };

export function createFirstRun(progress: Progress, { profile, water, nutrition }: Services) {
  async function load(locale: AppLocale): Promise<SetupState> {
    try {
      if (!await progress.needsSetup()) return { status: 'ready' };
      const [person, goal, targets] = await Promise.all([
        profile.getProfile(), water.getDefaultGoal(), nutrition.getTargets(),
      ]);
      if (!person.ok || !goal.ok || !targets.ok) return { status: 'error' };
      return { status: 'setup', draft: {
        ...nameDraft(person.value), ...waterGoalDraft(goal.value, locale), ...nutritionGoalsDraft(targets.value, locale),
      } };
    } catch { return { status: 'error' }; }
  }

  // Omitting the draft explicitly skips setup. No day or reward is created here.
  async function complete(draft?: SettingDraft): Promise<Outcome> {
    try {
      if (draft) {
        const person = validateNameDraft(draft);
        const goal = validateWaterGoalDraft(draft);
        const targets = validateNutritionGoalsDraft(draft);
        if (!person.ok || !goal.ok || !targets.ok) {
          return { ok: false, errors: {
            ...(!person.ok && person.errors), ...(!goal.ok && goal.errors), ...(!targets.ok && targets.errors),
          } };
        }
        await progress.beginSave();
        // Today has not mounted yet. The first day will inherit this default.
        if (!(await water.setDefaultGoal(goal.value)).ok) return { ok: false };
        if (!(await nutrition.setTargets(targets.value)).ok) return { ok: false };
        if (!(await profile.setDisplayName(person.value.displayName ?? '')).ok) return { ok: false };
      }
      await progress.finish();
      return { ok: true };
    } catch { return { ok: false }; }
  }

  return { load, complete };
}
