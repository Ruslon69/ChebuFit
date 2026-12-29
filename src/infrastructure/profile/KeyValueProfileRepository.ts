import { decodeProfileState, type ProfileRepository, type ProfileResult, type ProfileState } from '../../features/profile';

type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };

export function createKeyValueProfileRepository(storage: Storage, mode: 'real' | 'developmentDemo'): ProfileRepository {
  const identity = `@chebufit/profile/${mode}`;
  return {
    identity,
    async load(): Promise<ProfileResult<ProfileState | null>> {
      let raw: string | null;
      try { raw = await storage.getItem(identity); } catch { return { ok: false, error: 'storageUnavailable' }; }
      if (raw === null) return { ok: true, value: null };
      let state: unknown;
      try { state = JSON.parse(raw); } catch { return { ok: false, error: 'corruptData' }; }
      return decodeProfileState(state);
    },
    async save(state) {
      const valid = decodeProfileState(state);
      if (!valid.ok) return valid;
      try { await storage.setItem(identity, JSON.stringify(valid.value)); }
      catch { return { ok: false, error: 'storageUnavailable' }; }
      return { ok: true, value: undefined };
    },
  };
}
