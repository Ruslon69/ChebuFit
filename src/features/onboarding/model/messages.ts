import type { AppLocale } from '../../../shared/i18n/messages';

const messages = {
  ru: {
    name: 'Как к вам обращаться?',
    intro: 'Имя появится в приветствии на главной. Можно оставить поле пустым.',
    water: 'Сколько воды в день?',
    waterHelp: 'Укажите свою цель в литрах. На главной можно будет отмечать воду по 250 мл.',
    nutrition: 'Ваши цели питания',
    nutritionHelp: 'Задайте дневные цели или оставьте начальные значения. Позже их можно изменить в профиле.',
    step: (n: number) => `Шаг ${n} из 3`,
    next: 'Дальше', back: 'Назад', skip: 'Настроить позже', finish: 'Сохранить и начать',
    loading: 'Открываем ChebuFit…', retry: 'Повторить', open: 'Открыть дневник',
    readError: 'Не удалось прочитать настройки. Попробуйте ещё раз или откройте дневник.',
    saveError: 'Не все настройки удалось сохранить. Повторите попытку или проверьте цели позже в профиле.',
    skipError: 'Не удалось запомнить выбор. При следующем запуске настройка может открыться снова.',
  },
  en: {
    name: 'What should we call you?',
    intro: 'Your name will appear in the greeting on your home screen. You can leave this blank.',
    water: 'How much water per day?',
    waterHelp: 'Set your goal in litres. Log water in 250 ml portions from your home screen.',
    nutrition: 'Your nutrition goals',
    nutritionHelp: 'Set daily goals or keep the defaults. You can change them later in your profile.',
    step: (n: number) => `Step ${n} of 3`,
    next: 'Next', back: 'Back', skip: 'Set up later', finish: 'Save and start',
    loading: 'Opening ChebuFit…', retry: 'Retry', open: 'Open diary',
    readError: 'Could not load your settings. Try again or open your diary.',
    saveError: 'Some settings could not be saved. Try again or check your goals later in your profile.',
    skipError: 'Could not remember your choice. Setup may appear again on your next visit.',
  },
};
export const getSetupMessages = (locale: AppLocale) => messages[locale];
