type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

type Visibility = {
  status: 'idle' | 'reading' | 'ready' | 'writing' | 'readError' | 'writeError';
  visible: boolean;
};

// Keep weight off the home screen until we know this diary's preference.
export function createWeightVisibility(storage: Storage, mode: 'developmentDemo' | 'real') {
  const key = '@chebufit/settings/today-weight/v1/' + mode;
  const listeners = new Set<() => void>();
  let state: Visibility = { status: 'idle', visible: false };
  function update(status: Visibility['status'], visible: boolean) {
    state = { status, visible };
    listeners.forEach(listener => listener());
  }
  async function readVisibility() {
    const raw = await storage.getItem(key);
    if (raw !== null && raw !== 'show' && raw !== 'hide') throw Error('Unknown preference');
    return raw !== 'hide';
  }
  async function load() {
    if (state.status !== 'idle' && state.status !== 'readError') return;
    update('reading', false);
    try {
      update('ready', await readVisibility());
    } catch { update('readError', false); }
  }
  async function save(visible: boolean) {
    if (state.status !== 'ready' && state.status !== 'writeError') return;
    update('writing', false);
    try {
      await storage.setItem(key, visible ? 'show' : 'hide');
      update('ready', visible);
    } catch {
      // Storage can report an error after committing. Never reveal weight from a stale snapshot.
      try {
        const saved = await readVisibility();
        update(saved === visible ? 'ready' : 'writeError', saved);
      } catch { update('readError', false); }
    }
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    load, save,
  };
}
