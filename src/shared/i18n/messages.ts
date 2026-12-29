type Messages = {
  navigation: {
    today: string;
    nutrition: string;
    workouts: string;
    progress: string;
    designSystem: string;
  };
  development: {
    screenSubtitle: string;
  };
  quickAdd: {
    open: string;
    close: string;
    title: string;
    subtitle: string;
    actionHint: string;
    waterSaved: string;
    saveError: string;
    actions: Record<'food' | 'barcode' | 'water' | 'workout' | 'weight' | 'measurement', string>;
  };
};

const translations = {
  en: {
    quickAdd: {
      open: 'Quick add', close: 'Close quick add', title: 'Quick add',
      subtitle: 'Choose an action for your day.', actionHint: 'Open this action.', waterSaved: 'Added 250 ml of water', saveError: 'Could not save water. Please try again.',
      actions: { food: 'Add food', barcode: 'Scan a product', water: '+250 ml of water', workout: 'My workouts', weight: 'Add weight', measurement: 'Add a measurement' },
    },
    navigation: {
      today: 'Today', nutrition: 'Nutrition', workouts: 'Workouts',
      progress: 'Progress', designSystem: 'Design system',
    },
    development: {
      screenSubtitle: 'This section is under development.',
    },
  },
  ru: {
    quickAdd: {
      open: 'Быстро добавить', close: 'Закрыть быстрые действия', title: 'Быстро добавить',
      subtitle: 'Всё нужное для вашего дня.', actionHint: 'Открыть действие.', waterSaved: 'Добавлено 250 мл воды', saveError: 'Не удалось сохранить воду. Попробуйте ещё раз.',
      actions: { food: 'Добавить еду', barcode: 'Сканировать продукт', water: '+250 мл воды', workout: 'Мои тренировки', weight: 'Добавить вес', measurement: 'Добавить замер' },
    },
    navigation: {
      today: 'Сегодня', nutrition: 'Питание', workouts: 'Тренировки',
      progress: 'Прогресс', designSystem: 'Дизайн-система',
    },
    development: {
      screenSubtitle: 'Раздел находится в разработке.',
    },
  },
} satisfies Record<string, Messages>;

export type AppLocale = keyof typeof translations;

export function getMessages(locale: AppLocale): Messages {
  return translations[locale];
}
