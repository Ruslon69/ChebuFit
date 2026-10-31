import type { ActiveWorkoutUIController } from './ActiveWorkoutUIController';
/** One display refresh source, stopped in background; elapsed/rest values remain timestamp-based. */
export function createActiveWorkoutRuntime(ui: Pick<ActiveWorkoutUIController, 'recover' | 'subscribe' | 'getSnapshot'>, clock: { now: () => string; schedule: (tick: () => void) => () => void }) {
  let value = clock.now(), foreground = true, started = false, cancelTick: (() => void) | null = null, unsubscribe: (() => void) | null = null;
  const listeners = new Set<() => void>();
  const tick = () => { value = clock.now(); for (const listener of listeners) { try { listener(); } catch { /* One display subscriber must not stop recovery or the clock. */ } } };
  const reconcile = () => { const running = started && foreground && ui.getSnapshot().active.session?.status === 'inProgress'; if (running && !cancelTick) cancelTick = clock.schedule(tick); else if (!running && cancelTick) { cancelTick(); cancelTick = null; } };
  return {
    getSnapshot: () => value,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    start(isForeground = true) { if (started) return; started = true; foreground = isForeground; unsubscribe = ui.subscribe(() => { tick(); reconcile(); }); tick(); void ui.recover(); reconcile(); },
    setForeground(active: boolean) { foreground = active; if (active) tick(); reconcile(); },
    stop() { started = false; unsubscribe?.(); unsubscribe = null; cancelTick?.(); cancelTick = null; },
  };
}
