import type { AppLocale } from '../../../shared/i18n/messages';
import type { ProfileFieldId } from './settings';

type ProfileMessages = {
  title: string; intro: string; identity: string; nameHelp: string;
  planTitle: string; planHelp: string; savePlan: string; planOff: string;
  waterTitle: string; waterHelp: string; nutritionTitle: string; nutritionHelp: string;
  name: string; water: string; energy: string; protein: string; fat: string; carbs: string;
  litresPerDay: string; kcal: string; grams: string; saveName: string; saveWater: string; saveNutrition: string;
  saved: string; waterSaved: string; saveFailed: string; loadFailed: string; retry: string; loading: string; done: string;
  errors: Record<ProfileFieldId, string>;
};

const messages = {
  ru: {
    title: 'Профиль', intro: 'Ваше имя и дневные цели.',
    identity: 'Как к вам обращаться', nameHelp: 'Имя для приветствия на главной. Можно оставить пустым.',
    planTitle: 'План питания', savePlan: 'Сохранить план', planOff: 'План выключен',
    planHelp: 'Выберите приёмы пищи на каждый день. Когда запишете еду во все выбранные разделы за сегодня, получите 1 апельсин. Чтобы выключить план, снимите все отметки.',
    waterTitle: 'Цель по воде', waterHelp: 'Новая цель начнёт действовать со следующего дня.',
    nutritionTitle: 'Цели питания', nutritionHelp: 'Изменения сразу обновят цели в дневнике и на главной.',
    name: 'Имя', water: 'Вода', energy: 'Калории', protein: 'Белки', fat: 'Жиры', carbs: 'Углеводы',
    litresPerDay: 'л в день', kcal: 'ккал', grams: 'г',
    saveName: 'Сохранить имя', saveWater: 'Сохранить цель воды', saveNutrition: 'Сохранить цели питания',
    saved: 'Сохранено', waterSaved: 'Цель сохранена для следующих дней.',
    saveFailed: 'Не удалось подтвердить сохранение. Повторите попытку.',
    loadFailed: 'Не удалось загрузить данные этого раздела.', retry: 'Повторить', loading: 'Загружаем…', done: 'Готово',
    errors: {
      name: 'До 60 символов, без переносов строки.',
      water: 'Введите число больше нуля, до трёх знаков после запятой.',
      energy: 'Введите число больше нуля, до двух знаков после запятой.',
      protein: 'Введите ноль или положительное число, до трёх знаков после запятой.',
      fat: 'Введите ноль или положительное число, до трёх знаков после запятой.',
      carbs: 'Введите ноль или положительное число, до трёх знаков после запятой.',
    },
  },
  en: {
    title: 'Profile', intro: 'Your name and daily goals.',
    identity: 'What should we call you?', nameHelp: 'A name for your home screen greeting. You can leave it blank.',
    planTitle: 'Meal plan', savePlan: 'Save meal plan', planOff: 'Plan is off',
    planHelp: 'Choose your daily meals. Log the last missing meal today to earn 1 orange. Clear every selection to turn the plan off.',
    waterTitle: 'Water goal', waterHelp: 'The new goal takes effect from the next day.',
    nutritionTitle: 'Nutrition goals', nutritionHelp: 'Changes immediately update goals in your diary and on the home screen.',
    name: 'Name', water: 'Water', energy: 'Calories', protein: 'Protein', fat: 'Fat', carbs: 'Carbs',
    litresPerDay: 'l per day', kcal: 'kcal', grams: 'g',
    saveName: 'Save name', saveWater: 'Save water goal', saveNutrition: 'Save nutrition goals',
    saved: 'Saved', waterSaved: 'Goal saved for future days.',
    saveFailed: 'Could not confirm the save. Please try again.',
    loadFailed: 'Could not load this section.', retry: 'Retry', loading: 'Loading…', done: 'Done',
    errors: {
      name: 'Up to 60 characters, with no line breaks.',
      water: 'Enter a positive number with up to three decimal places.',
      energy: 'Enter a positive number with up to two decimal places.',
      protein: 'Enter zero or a positive number with up to three decimal places.',
      fat: 'Enter zero or a positive number with up to three decimal places.',
      carbs: 'Enter zero or a positive number with up to three decimal places.',
    },
  },
} satisfies Record<AppLocale, ProfileMessages>;

export const getProfileMessages = (locale: AppLocale): ProfileMessages => messages[locale];
