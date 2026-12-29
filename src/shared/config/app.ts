import { expo } from '../../../app.json';
import { currentLocale } from '../i18n/locale';

export const appConfig = {
  displayName: expo.name,
  get defaultLocale() { return currentLocale(); },
} as const;
