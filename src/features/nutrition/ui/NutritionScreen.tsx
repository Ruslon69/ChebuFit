import { mascotAssets } from '../../../shared/assets/mascot';
import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, AppState, Image, Pressable, StyleSheet, View } from 'react-native';
import { nutritionService } from '../../../application/nutrition/nutrition';
import { useNutritionDiary } from '../../../application/nutrition/useNutritionDiary';
import { useLocale } from '../../../shared/i18n/useMessages';
import { getLocalDateKey } from '../../../shared/utils/localCalendar';
import { Screen } from '../../../shared/ui/Screen';
import { AppText } from '../../../shared/ui/AppText';
import { IconButton } from '../../../shared/ui/IconButton';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { tokens as t } from '../../../shared/theme/tokens';
import type { NutritionDiaryEntry } from '../domain/types';
import { addFoodRoute, shiftDiaryDate, syncDiaryDates, toDiaryMeals } from '../model/diaryPresentation';
import { getNutritionMessages, nutritionFormatters } from '../model/messages';
import { MealSection, NutritionDailySummary } from './DiaryContent';
import { NutritionEntryEditor } from './NutritionEntryEditor';

export function NutritionScreen() {
  const router = useRouter(), locale = useLocale();
  const copy = getNutritionMessages(locale), format = nutritionFormatters(locale);
  const [dates, setDates] = useState(() => {
    const today = getLocalDateKey(new Date());
    return { today, selected: today };
  });
  const { today, selected: selectedDate } = dates;
  const [editing, setEditing] = useState<NutritionDiaryEntry | null>(null);
  useFocusEffect(useCallback(() => {
    const sync = () => {
      const current = getLocalDateKey(new Date());
      setDates(previous => syncDiaryDates(previous, current));
    };
    sync();
    const timer = setInterval(sync, 30000);
    const sub = AppState.addEventListener('change', value => { if (value === 'active') sync(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []));
  const { state, refresh } = useNutritionDiary(selectedDate);
  const meals = useMemo(() => state.view ? toDiaryMeals(state.view) : [], [state.view]);
  const plan = selectedDate === today ? state.view?.plan : undefined;
  const addFood = (meal: NutritionDiaryEntry['meal']) => {
    const current = syncDiaryDates(dates, getLocalDateKey(new Date()));
    router.push(addFoodRoute(current.selected, meal));
  };
  const changeDate = (date: typeof today) => {
    setEditing(null);
    setDates(syncDiaryDates({ today, selected: date }, getLocalDateKey(new Date())));
  };
  return (
    <>
      <Screen scroll edges={['top', 'left', 'right']} contentContainerStyle={styles.content} testID="nutrition-screen">
        <View style={styles.title}>
          <Image accessible={false} resizeMode="contain" source={mascotAssets.nutrition} style={styles.mascot} />
          <AppText maxFontSizeMultiplier={t.accessibility.headingTextScale} variant="pageTitle" style={styles.flex}>{copy.title}</AppText>
          <IconButton icon="home" variant="ghost" label={copy.overview} onPress={() => router.navigate('/')} testID="nutrition-overview" />
        </View>
        <View style={styles.dates}>
          <IconButton
            icon="chevronLeft" variant="ghost" label={copy.previous} disabled={selectedDate <= '0001-01-01'}
            onPress={() => changeDate(shiftDiaryDate(selectedDate, -1))} testID="nutrition-previous"
          />
          <Pressable
            onPress={() => changeDate(today)} accessibilityRole="button"
            accessibilityLabel={`${format.date(selectedDate, today)}. ${copy.returnToday}`}
            style={({ pressed }) => [styles.dateLabel, pressed && { opacity: t.opacity.pressed }]} testID="nutrition-date"
          >
            <AppText maxFontSizeMultiplier={t.accessibility.bodyTextScale} variant="label" align="center">{format.date(selectedDate, today)}</AppText>
            {selectedDate !== today && (
              <AppText maxFontSizeMultiplier={t.accessibility.bodyTextScale} variant="caption" tone="primaryText" align="center">{copy.today}</AppText>
            )}
          </Pressable>
          <IconButton
            icon="chevron" variant="ghost" label={copy.next} disabled={selectedDate >= today} testID="nutrition-next"
            onPress={() => { if (selectedDate < today) changeDate(shiftDiaryDate(selectedDate, 1)); }}
          />
        </View>
        {state.status === 'loading' ? (
          <Card>
            <View style={styles.loading} testID="nutrition-loading">
              <ActivityIndicator color={t.colors.primaryText} />
              <AppText maxFontSizeMultiplier={t.accessibility.bodyTextScale} tone="textSecondary">{copy.loading}</AppText>
            </View>
          </Card>
        ) : state.status === 'error' ? (
          <Card>
            <View style={styles.error} testID="nutrition-error">
              <AppText maxFontSizeMultiplier={t.accessibility.headingTextScale} variant="cardTitle">{copy.unavailable}</AppText>
              <Button maxFontSizeMultiplier={t.accessibility.controlTextScale} label={copy.retry} variant="secondary" testID="nutrition-retry" onPress={() => void refresh()} />
            </View>
          </Card>
        ) : (
          <>
            <NutritionDailySummary view={state.view} copy={copy} number={format.number} />
            {plan && <Card testID="nutrition-plan">
              <View style={styles.meals}>
                <View style={styles.title}>
                  <AppText variant="cardTitle" style={styles.flex}>{copy.plan}</AppText>
                  <IconButton icon="edit" label={copy.planEdit} variant="ghost" onPress={() => router.push('/profile')} />
                </View>
                <AppText tone={plan.missing.length ? 'textSecondary' : 'success'} accessibilityLiveRegion="polite">
                  {plan.missing.length ? copy.planCount(plan.meals.length - plan.missing.length, plan.meals.length) : copy.planDone}
                </AppText>
                {plan.missing.map(meal => <Button key={meal} label={copy.planAdd(copy.meals[meal])} variant="secondary"
                  testID={'plan-add-' + meal} onPress={() => addFood(meal)} />)}
              </View>
            </Card>}
            <View style={styles.meals}>
              {meals.map(meal => (
                <MealSection
                  key={meal.meal} meal={meal} copy={copy} number={format.number} onEdit={setEditing}
                  onAdd={addFood}
                />
              ))}
            </View>
          </>
        )}
      </Screen>
      {editing && (
        <NutritionEntryEditor
          key={editing.id} entry={editing} dateLabel={format.date(editing.localDate, today)} copy={copy} onClose={() => setEditing(null)}
          onSave={async (quantityGrams, meal) => (await nutritionService.updateEntryDetails(editing.localDate, editing.id, { quantityGrams, meal })).ok}
          onDelete={async () => (await nutritionService.deleteEntry(editing.localDate, editing.id)).ok}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  mascot: { width: 60, height: 64 },
  content: { paddingTop: t.spacing.md, gap: t.spacing.md }, title: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }, flex: { flex: 1 },
  dates: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs, marginBottom: t.spacing.none },
  dateLabel: { flex: 1, minHeight: t.size.touchTarget, justifyContent: 'center', gap: t.spacing.xs },
  meals: { gap: t.spacing.md }, loading: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }, error: { gap: t.spacing.lg },
});
