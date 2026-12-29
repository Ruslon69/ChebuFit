import { rewardsMock } from '../../rewards';
import type { TodayViewModel } from './TodayViewModel';

export const todayMock = {
  greeting: 'evening',
  name: 'Руслан',
  date: '2026-10-17T12:00:00+02:00',
  orangeBalance: rewardsMock.orangeBalance,
  workout: { title: 'Грудь + трицепс', exerciseCount: 6, durationMinutes: 55 },
  weight: { kg: 85, date: '17.10.2026', changeKg: -0.6, since: '17.09.2026' },
} satisfies Omit<TodayViewModel, 'water' | 'nutrition'>;
