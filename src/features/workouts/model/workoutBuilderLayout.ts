import { tokens as t } from '../../../shared/theme/tokens';
/** Native multiline measurement grows/shrinks; reserve two readable empty lines. */
export function descriptionMinimumHeight(fontScale: number): number {
  const scale = Number.isFinite(fontScale) ? Math.max(1, Math.min(fontScale, t.accessibility.controlTextScale)) : 1;
  return Math.ceil(t.typography.body.lineHeight * scale * 2 + t.spacing.md * 2 + t.stroke.thin * 2);
}
/** The keyboard replaces the bottom safe area; the visual gap remains 16pt. */
export function workoutFooterBottomPadding(bottomInset: number, keyboardOpen: boolean): number {
  return t.spacing.lg + (keyboardOpen || !Number.isFinite(bottomInset) ? 0 : Math.max(0, bottomInset));
}
