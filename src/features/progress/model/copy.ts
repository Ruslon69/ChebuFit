import { useLocale } from '../../../shared/i18n/useMessages';
import type { Metric } from './measurements';

const messages = {
  ru: {
    body: 'Замеры', training: 'Тренировки', weight: 'Вес', waist: 'Талия', hips: 'Бёдра', chest: 'Грудь',
    kg: 'кг', cm: 'см', days30: '30 дней', days90: '90 дней', all: 'Всё время',
    history: 'История', first: 'Пока нет записей', noPeriod: 'За этот период записей нет',
    hint: 'Добавьте первый результат. После второй записи появится график.',
    single: 'Для графика нужна ещё одна запись за другой день.',
    change: 'Изменение за период', chart: 'Динамика', more: 'Показать ещё', add: 'Добавить запись',
    edit: 'Изменить запись', save: 'Сохранить', date: 'Дата', dateHelp: 'ДД.ММ.ГГГГ',
    today: 'Сегодня', yesterday: 'Вчера', done: 'Готово', loading: 'Загрузка замеров',
    remove: 'Удалить запись', cancel: 'Отмена', confirm: 'Удалить', retry: 'Повторить',
    invalidDate: 'Введите дату в формате ДД.ММ.ГГГГ, не позднее сегодняшней.',
    invalidWeight: 'Введите вес больше нуля, до трёх знаков после запятой.',
    invalidSize: 'Введите значение больше нуля, до одного знака после запятой.',
    replace: 'За этот день уже записано', replaceButton: 'Заменить значение',
    readError: 'Не удалось прочитать замеры. Записи не изменены.',
    writeError: 'Не удалось подтвердить сохранение. Проверьте историю или повторите попытку.',
    conflict: 'Запись уже изменилась. Откройте её заново из истории.',
  },
  en: {
    body: 'Measurements', training: 'Workouts', weight: 'Weight', waist: 'Waist', hips: 'Hips', chest: 'Chest',
    kg: 'kg', cm: 'cm', days30: '30 days', days90: '90 days', all: 'All time',
    history: 'History', first: 'No entries yet', noPeriod: 'No entries in this period',
    hint: 'Add your first reading. A second entry will start your chart.',
    single: 'Add a reading on another day to see your chart.',
    change: 'Change over period', chart: 'Trend', more: 'Show more', add: 'Add entry',
    edit: 'Edit entry', save: 'Save', date: 'Date', dateHelp: 'DD.MM.YYYY',
    today: 'Today', yesterday: 'Yesterday', done: 'Done', loading: 'Loading measurements',
    remove: 'Delete entry', cancel: 'Cancel', confirm: 'Delete', retry: 'Retry',
    invalidDate: 'Enter DD.MM.YYYY for today or an earlier date.',
    invalidWeight: 'Enter a positive weight with up to three decimal places.',
    invalidSize: 'Enter a positive number with up to one decimal place.',
    replace: 'Already recorded for this day', replaceButton: 'Replace value',
    readError: 'Could not load measurements. Your records are unchanged.',
    writeError: 'Could not confirm the save. Check history or try again.',
    conflict: 'This reading has changed. Reopen it from history.',
  },
};
export function useMeasurementCopy() {
  const locale = useLocale();
  const copy = messages[locale];
  const unit = (metric: Metric) => metric === 'weight' ? copy.kg : copy.cm;
  return { copy, locale, unit };
}
