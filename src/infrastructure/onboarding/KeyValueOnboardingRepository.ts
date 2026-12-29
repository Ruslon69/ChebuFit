type Storage = {
  getItem(key: string): Promise<string | null>;
  getAllKeys(): Promise<readonly string[]>;
  setItem(key: string, value: string): Promise<void>;
};

export function createOnboardingRepository(storage: Storage, mode: 'real' | 'developmentDemo') {
  const key = `@chebufit/onboarding/${mode}`;
  return {
    async needsSetup() {
      const marker = await storage.getItem(key);
      // A partial save can already have created profile and goal keys.
      if (marker !== null) return marker === 'saving-v1';
      const keys = await storage.getAllKeys();
      return !keys.some(item => {
        const [prefix, feature, scope] = item.split('/');
        return prefix === '@chebufit' && feature !== 'onboarding' && scope === mode;
      });
    },
    beginSave: () => storage.setItem(key, 'saving-v1'),
    finish: () => storage.setItem(key, 'done-v1'),
  };
}
