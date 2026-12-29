import { workoutText } from '../model/workoutText';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button, type ButtonProps } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
export function WorkoutError({ message }: { message: string }) {
  return <View style={styles.error} accessibilityLiveRegion="polite" testID="workout-error"><AppText variant="bodySecondary" tone="destructive" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{message}</AppText></View>;
}
export function WorkoutConfirmation({ title, message, action, onConfirm, onCancel, busy = false, actionVariant = 'destructive', cancelLabel = workoutText("Остаться") }: { title: string; message: string; action: string; onConfirm: () => void; onCancel: () => void; busy?: boolean; actionVariant?: ButtonProps['variant']; cancelLabel?: string }) {
  const insets = useSafeAreaInsets();
  return <Modal transparent animationType="fade" onRequestClose={() => { if (!busy) onCancel(); }}>
    <View style={[styles.overlay, { paddingTop: insets.top + t.spacing.lg, paddingBottom: insets.bottom + t.spacing.lg }]}>
      <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => { if (!busy) onCancel(); }} />
      <Card><View accessibilityViewIsModal style={styles.content} testID="workout-confirmation">
        <AppText variant="sectionTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{title}</AppText>
        <AppText tone="textSecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{message}</AppText>
        <Button label={action} variant={actionVariant} loading={busy} onPress={onConfirm} testID="workout-confirm-action" />
        <Button label={cancelLabel} variant="ghost" disabled={busy} onPress={onCancel} testID="workout-confirm-cancel" />
      </View></Card>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  error: { padding: t.spacing.lg, borderRadius: t.radii.control, backgroundColor: t.colors.destructiveSubtle },
  overlay: { flex: 1, justifyContent: 'center', paddingHorizontal: t.spacing.page, backgroundColor: t.colors.scrim }, content: { gap: t.spacing.lg },
});
