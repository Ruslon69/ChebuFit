import { failure, immutable, type WorkoutTemplate } from '../domain/workout';
import { workoutErrorMessage, type WorkoutFailure } from '../model/workoutBuilder';
import type { WorkoutService } from './WorkoutService';
export function createWorkoutTemplateListController(service: Pick<WorkoutService, 'listTemplates' | 'deleteTemplate'>) {
  let state = immutable({ templates: [] as readonly WorkoutTemplate[], loading: true, busyId: null as string | null, blocked: false, error: null as string | null, failure: null as WorkoutFailure | null });
  let request = 0;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<typeof state>) => { state = immutable({ ...state, ...patch }); for (const listener of listeners) listener(); };
  const load = async () => {
    const generation = ++request;
    try {
      const result = await service.listTemplates(); if (generation !== request) return;
      if (result.ok) publish({ templates: result.value, loading: false, error: null, failure: null });
      else publish({ loading: false, error: workoutErrorMessage(result.error, 'load'), failure: result, blocked: state.blocked || result.error === 'writeUncertain' });
    } catch { if (generation === request) publish({ loading: false, error: workoutErrorMessage('storageUnavailable', 'load'), failure: failure('storageUnavailable') }); }
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load,
    async remove(template: WorkoutTemplate): Promise<boolean> {
      if (state.busyId || state.blocked) return false;
      publish({ busyId: template.id, error: null, failure: null });
      try {
        const result = await service.deleteTemplate(template.id, template);
        if (!result.ok) { publish({ busyId: null, error: workoutErrorMessage(result.error, 'delete'), failure: result, blocked: result.error === 'writeUncertain' }); return false; }
        publish({ busyId: null, templates: state.templates.filter(item => item.id !== template.id) }); return true;
      } catch { publish({ busyId: null, error: workoutErrorMessage('storageUnavailable', 'delete'), failure: failure('storageUnavailable') }); return false; }
    },
  };
}
