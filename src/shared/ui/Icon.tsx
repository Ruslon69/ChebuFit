import type { ComponentProps } from 'react';
import { SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { tokens } from '../theme/tokens';

const symbols = {
  home: { ios: 'house', android: 'home', web: 'home' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  nutrition: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  workouts: { ios: 'dumbbell', android: 'fitness_center', web: 'fitness_center' },
  progress: { ios: 'chart.xyaxis.line', android: 'trending_up', web: 'trending_up' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  check: { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' },
  palette: { ios: 'paintpalette', android: 'palette', web: 'palette' },
  profile: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  water: { ios: 'drop', android: 'water_drop', web: 'water_drop' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  arrowUp: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  arrowDown: { ios: 'arrow.down', android: 'arrow_downward', web: 'arrow_downward' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  skip: { ios: 'forward.end.fill', android: 'skip_next', web: 'skip_next' },
  barcode: { ios: 'barcode.viewfinder', android: 'barcode_scanner', web: 'barcode_scanner' },
  weight: { ios: 'scalemass', android: 'monitor_weight', web: 'monitor_weight' },
  measurement: { ios: 'ruler', android: 'straighten', web: 'straighten' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
} satisfies Record<string, ComponentProps<typeof SymbolView>['name']>;

export type IconName = keyof typeof symbols;
type IconProps = { name: IconName; size?: 'small' | 'medium' | 'large'; color?: ColorValue };
const sizes = { small: tokens.size.iconSmall, medium: tokens.size.icon, large: tokens.size.iconLarge };

// Decorative: the parent control or adjacent text supplies the accessible label.
export function Icon({ name, size = 'medium', color = tokens.colors.textSecondary }: IconProps) {
  return (
    <SymbolView
      name={symbols[name]}
      size={sizes[size]}
      tintColor={color}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
