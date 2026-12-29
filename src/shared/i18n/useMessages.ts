import { useSyncExternalStore } from 'react';
import { language } from './locale';
import { getMessages } from './messages';

export function useLocale() {
  return useSyncExternalStore(language.subscribe, language.read, language.read);
}

export function useMessages() {
  return getMessages(useLocale());
}
