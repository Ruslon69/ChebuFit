import type { AppLocale } from './messages';

type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };
export function createLanguagePreference() {
  let language: AppLocale = 'ru';
  const listeners = new Set<() => void>();
  let writing = false;
  // This key must not count as an existing diary during onboarding.
  const key = '@chebufit/preferences/language-v1';
  const update = (next: AppLocale) => {
    if (language === next) return;
    language = next;
    for (const listener of listeners) listener();
  };
  return {
    read: () => language,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async load(storage: Storage, device: string) {
      const stored = await storage.getItem(key).catch(() => null);
      update(stored === 'en' || stored === 'ru' ? stored : /^en(?:[-_]|$)/i.test(device) ? 'en' : 'ru');
    },
    async save(storage: Storage, choice: AppLocale) {
      if (writing) return false;
      writing = true;
      try {
        await storage.setItem(key, choice);
        update(choice);
        return true;
      } catch {
        return false;
      } finally {
        writing = false;
      }
    },
  };
}

export const language = createLanguagePreference();
export const currentLocale = language.read;
export const localText = (ru: string, en: string) => currentLocale() === 'en' ? en : ru;
