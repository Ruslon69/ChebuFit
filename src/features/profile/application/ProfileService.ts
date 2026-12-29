export type Profile = Readonly<{ displayName: string | null }>;
export type ProfileState = Readonly<{ schemaVersion: 1; profile: Profile }>;
export type ProfileResult<T> = Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; error: 'invalidName' | 'corruptData' | 'unsupportedSchema' | 'storageUnavailable' }>;

export interface ProfileRepository {
  readonly identity: string;
  load(): Promise<ProfileResult<ProfileState | null>>;
  save(state: ProfileState): Promise<ProfileResult<void>>;
}

export function normalizeDisplayName(value: string): ProfileResult<string | null> {
  const name = value.trim();
  if (name.length > 60 || /[\u0000-\u001f\u007f]/.test(value)) return { ok: false, error: 'invalidName' };
  return { ok: true, value: name || null };
}

export function decodeProfileState(value: unknown): ProfileResult<ProfileState> {
  const corrupt = { ok: false, error: 'corruptData' } as const;
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('schemaVersion' in value)) return corrupt;
  if (value.schemaVersion !== 1) return { ok: false, error: 'unsupportedSchema' };
  if (!('profile' in value) || !value.profile || typeof value.profile !== 'object' || !('displayName' in value.profile)) return corrupt;
  const name = value.profile.displayName;
  if (name === null) return { ok: true, value: { schemaVersion: 1, profile: { displayName: null } } };
  if (typeof name !== 'string') return corrupt;
  const normalized = normalizeDisplayName(name);
  if (!normalized.ok || normalized.value !== name) return corrupt;
  return { ok: true, value: { schemaVersion: 1, profile: { displayName: name } } };
}

type Scope = { tail: Promise<void>; listeners: Set<(profile: Profile) => void> };
const scopes = new Map<string, Scope>();

export function createProfileService(repository: ProfileRepository) {
  let scope = scopes.get(repository.identity);
  if (!scope) {
    scope = { tail: Promise.resolve(), listeners: new Set() };
    scopes.set(repository.identity, scope);
  }
  const shared = scope;
  const serial = <T,>(operation: () => Promise<ProfileResult<T>>): Promise<ProfileResult<T>> => {
    const task = shared.tail.then(operation).catch((): ProfileResult<T> => ({ ok: false, error: 'storageUnavailable' }));
    shared.tail = task.then(() => undefined);
    return task;
  };
  return {
    subscribe(listener: (profile: Profile) => void) {
      shared.listeners.add(listener);
      return () => { shared.listeners.delete(listener); };
    },
    getProfile(): Promise<ProfileResult<Profile>> {
      return serial(async () => {
        const loaded = await repository.load();
        return loaded.ok ? { ok: true, value: loaded.value?.profile ?? { displayName: null } } : loaded;
      });
    },
    setDisplayName(name: string): Promise<ProfileResult<Profile>> {
      const normalized = normalizeDisplayName(name);
      if (!normalized.ok) return Promise.resolve(normalized);
      return serial(async () => {
        const loaded = await repository.load();
        if (!loaded.ok) return loaded;
        const profile = { displayName: normalized.value };
        const saved = await repository.save({ schemaVersion: 1, profile });
        if (!saved.ok) return saved;
        for (const listener of shared.listeners) {
          try { listener(profile); } catch { /* A consumer cannot invalidate a saved profile. */ }
        }
        return { ok: true, value: profile };
      });
    },
  };
}
