import { expo } from '../../../app.json';
import { currentLocale } from '../i18n/locale';

/** Public lookup context, not credentials. Replace market/preferences when settings exist. */
export const foodCatalogConfig = {
  userAgent: `ChebuFit/${expo.version} (https://github.com/Ruslon69/ChebuFit)`,
  get languages() { return currentLocale() === 'en' ? ['en', 'ru', 'nl'] : ['ru', 'en', 'nl']; },
  countryCode: 'nl',
} as const;
