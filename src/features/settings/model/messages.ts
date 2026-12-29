import { useLocale } from '../../../shared/i18n/useMessages';

const translations = {
  ru: {
    title: 'Настройки', profile: 'Профиль и цели', goals: 'Имя, вода, питание и план приёмов пищи',
    today: 'Экран «Сегодня»', weight: 'Показывать вес',
    hint: 'Вес и его изменение можно скрыть на главной. Все замеры останутся в разделе «Прогресс».',
    loading: 'Загружаем настройки', retry: 'Повторить',
    readError: 'Не удалось прочитать настройку. Пока вес скрыт.',
    writeError: 'Не удалось сохранить изменение. Проверьте переключатель и попробуйте ещё раз.',
    feedback: 'Обратная связь', placeholder: 'Что можно улучшить?',
    shareHint: 'В сообщение войдут только ваш текст и версия ChebuFit. Приложение и получателя вы выберете сами.',
    share: 'Поделиться отзывом', shareError: 'Не удалось открыть меню отправки. Можно скопировать текст из поля.',
    done: 'Готово', version: 'Версия',
  },
  en: {
    title: 'Settings', profile: 'Profile and goals', goals: 'Name, water, nutrition and meal plan',
    today: 'Today screen', weight: 'Show weight',
    hint: 'Hide your weight and its change on Today. All measurements stay available in Progress.',
    loading: 'Loading settings', retry: 'Retry',
    readError: 'Could not load this setting. Weight is hidden for now.',
    writeError: 'Could not save your change. Check the switch and try again.',
    feedback: 'Feedback', placeholder: 'What could we improve?',
    shareHint: 'Only your text and the ChebuFit version are included. You choose the app and recipient.',
    share: 'Share feedback', shareError: 'Could not open sharing. You can copy the text from the field.',
    done: 'Done', version: 'Version',
  },
};

export const useSettingsCopy = () => translations[useLocale()];
