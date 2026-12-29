import type { AppLocale } from '../../../shared/i18n/messages';
import type { MacroId, MealId } from './TodayViewModel';

type TodayMessages = {
  greetings: Record<'morning' | 'afternoon' | 'evening', string>;
  profile: string;
  settings: string;
  orangeBalanceLabel: (balance: number, formattedBalance: string) => string;
  orangeBalanceUnavailable: string;
  calories: string;
  consumed: string;
  remaining: string;
  overTarget: string;
  waterReadError: string;
  waterWriteError: string;
  nutritionReadError: string;
  reload: string;
  target: string;
  kcal: string;
  grams: string;
  litres: string;
  kg: string;
  macros: Record<MacroId, string>;
  water: string;
  waterUnavailable: string;
  waterRemaining: (litres: string) => string;
  waterAdd: (ml: number) => string;
  waterAddLabel: (ml: number) => string;
  waterRemoveLabel: (ml: number) => string;
  waterComplete: string;
  nutrition: string;
  allMeals: string;
  meals: Record<MealId, string>;
  workout: string;
  workoutDetails: (count: number, minutes?: number) => string;
  continueWorkout: string; chooseWorkout: string; emptyWorkout: string; workoutLoading: string; workoutUnavailable: string; workoutUnnamed: string;
  startWorkout: string;
  weight: string;
  history: string;
  weightPeriod: (date: string) => string;
  previewTitle: string;
  profilePreview: string;
  workoutPreview: string;
  dismiss: string;
};

const messages = {
  ru: {
    orangeBalanceUnavailable: 'Баланс пока недоступен',
    greetings: { morning: 'Доброе утро', afternoon: 'Добрый день', evening: 'Добрый вечер' },
    profile: 'Открыть профиль', settings: 'Открыть настройки', calories: 'Калории', consumed: 'ккал съедено',
    orangeBalanceLabel: (balance: number, formattedBalance: string) => {
      const lastTwo = Math.abs(balance) % 100;
      const lastDigit = Math.abs(balance) % 10;
      const unit = lastTwo >= 11 && lastTwo <= 14 ? 'апельсинов'
        : lastDigit === 1 ? 'апельсин'
        : lastDigit >= 2 && lastDigit <= 4 ? 'апельсина' : 'апельсинов';
      return `Баланс: ${formattedBalance} ${unit}`;
    },
    remaining: 'Осталось', overTarget: 'Сверх цели', target: 'Цель', kcal: 'ккал', grams: 'г', litres: 'л', kg: 'кг',
    waterReadError: 'Не удалось загрузить данные о воде.',
    waterWriteError: 'Не удалось подтвердить запись воды. Обновите данные и проверьте объём.',
    nutritionReadError: 'Не удалось загрузить дневник питания.', reload: 'Обновить данные',
    macros: { protein: 'Белки', fat: 'Жиры', carbs: 'Углеводы' },
    water: 'Вода', waterUnavailable: 'Пока недоступно', waterRemaining: (litres: string) => `Ещё ${litres} л до цели`,
    waterAddLabel: (ml: number) => `Добавить ${ml} миллилитров воды`,
    waterRemoveLabel: (ml: number) => `Убавить ${ml} миллилитров воды`,
    waterAdd: (ml: number) => `+${ml} мл`, waterComplete: 'Цель достигнута',
    nutrition: 'Питание', allMeals: 'Все приёмы',
    meals: { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snacks: 'Перекусы' },
    workout: 'Тренировки',
    continueWorkout: 'Продолжить тренировку', chooseWorkout: 'Мои тренировки', emptyWorkout: 'Выберите программу или создайте свою', workoutLoading: 'Загружаем тренировки…', workoutUnavailable: 'Не удалось загрузить тренировки', workoutUnnamed: 'Тренировка',
    workoutDetails: (count: number, minutes?: number) => {
      const last = count % 10, teen = count % 100 >= 11 && count % 100 <= 14;
      const unit = teen ? 'упражнений' : last === 1 ? 'упражнение' : last >= 2 && last <= 4 ? 'упражнения' : 'упражнений';
      return `${count} ${unit}${minutes === undefined ? '' : ` · ~${minutes} мин`}`;
    },
    startWorkout: 'Начать тренировку', weight: 'Вес', history: 'История',
    weightPeriod: (date: string) => `с ${date}`,
    previewTitle: 'Скоро в ChebuFit', profilePreview: 'Профиль появится на следующем этапе.',
    workoutPreview: 'Экран активной тренировки появится на следующем этапе. Тренировка пока не запускается.',
    dismiss: 'Понятно',
  },
  en: {
    orangeBalanceUnavailable: 'Balance is currently unavailable',
    greetings: { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening' },
    profile: 'Open profile', settings: 'Open settings', calories: 'Calories', consumed: 'kcal eaten',
    orangeBalanceLabel: (balance: number, formattedBalance: string) => `Balance: ${formattedBalance} ${balance === 1 ? 'orange' : 'oranges'}`,
    remaining: 'Remaining', overTarget: 'Above target', target: 'Goal', kcal: 'kcal', grams: 'g', litres: 'l', kg: 'kg',
    waterReadError: 'Could not load water intake.',
    waterWriteError: 'Could not confirm your water entry. Refresh and check your total.',
    nutritionReadError: 'Could not load your food diary.', reload: 'Refresh data',
    macros: { protein: 'Protein', fat: 'Fat', carbs: 'Carbs' },
    water: 'Water', waterUnavailable: 'Currently unavailable', waterRemaining: (litres: string) => `${litres} l to go`,
    waterAddLabel: (ml: number) => `Add ${ml} milliliters of water`,
    waterRemoveLabel: (ml: number) => `Remove ${ml} milliliters of water`,
    waterAdd: (ml: number) => `+${ml} ml`, waterComplete: 'Goal reached',
    nutrition: 'Nutrition', allMeals: 'All meals',
    meals: { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' },
    workout: 'Workouts',
    continueWorkout: 'Continue workout', chooseWorkout: 'My workouts', emptyWorkout: 'Choose a program or create your own', workoutLoading: 'Loading workouts…', workoutUnavailable: 'Could not load workouts', workoutUnnamed: 'Workout',
    workoutDetails: (count: number, minutes?: number) => `${count} ${count === 1 ? 'exercise' : 'exercises'}${minutes === undefined ? '' : ` · ~${minutes} min`}`,
    startWorkout: 'Start workout', weight: 'Weight', history: 'History',
    weightPeriod: (date: string) => `since ${date}`,
    previewTitle: 'Coming to ChebuFit', profilePreview: 'Profile will be available in a later stage.',
    workoutPreview: 'The active workout screen will be added later. No workout has started.', dismiss: 'Got it',
  },
} satisfies Record<AppLocale, TodayMessages>;

export function getTodayMessages(locale: AppLocale): TodayMessages {
  return messages[locale];
}

export function createTodayFormatters(locale: AppLocale) {
  const language = locale === 'ru' ? 'ru-RU' : 'en-US';
  return {
    litres: (millilitres: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 3 }).format(millilitres / 1000),
    number: (value: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value),
    weight: (value: number) => new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 3 }).format(value),
    change: (value: number) => new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 3, signDisplay: 'exceptZero' }).format(value),
    date: (value: string) => {
      const text = new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(value));
      return text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
    },
  };
}

export type TodayCopy = ReturnType<typeof getTodayMessages>;
export type TodayFormatters = ReturnType<typeof createTodayFormatters>;
