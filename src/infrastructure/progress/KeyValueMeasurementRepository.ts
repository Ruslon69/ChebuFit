import type { MeasurementRepository } from '../../features/progress/application/MeasurementService';

type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export function createMeasurementRepository(store: Store, mode: 'developmentDemo' | 'real'): MeasurementRepository {
  const key = '@chebufit/measurements/' + mode;
  return {
    async load() {
      const raw = await store.getItem(key);
      return raw === null ? { schemaVersion: 1, readings: [], pending: [] } : JSON.parse(raw);
    },
    save: state => store.setItem(key, JSON.stringify(state)),
  };
}
