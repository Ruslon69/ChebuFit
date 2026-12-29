import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../shared/ui/AppText';
import { tokens as t } from '../../shared/theme/tokens';

// Two rows keep the four full labels readable without reducing the 44 pt target.
export const largeTabHeight = t.size.touchTarget + t.spacing.xs;

export function LargeTextTabs({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View role="tablist" style={[styles.bar, {
      paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right,
    }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const selected = index === state.index;
        const label = options.tabBarAccessibilityLabel ?? options.title ?? route.name;
        return (
          <Pressable key={route.key} testID={options.tabBarButtonTestID} accessibilityRole="tab"
            accessibilityLabel={label} accessibilityState={{ selected }}
            onLongPress={() => { emitter.emit({ type: 'tabLongPress', target: route.key }); }}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!selected && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={({ pressed }) => [styles.tab, selected && styles.selected, pressed && styles.pressed]}>
            <AppText accessible={false} variant={selected ? 'label' : 'bodySecondary'}
              align="center" tone={selected ? 'primaryText' : 'text'} maxFontSizeMultiplier={t.accessibility.controlTextScale}
              numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: t.colors.surface, flexDirection: 'row', flexWrap: 'wrap',
    borderTopColor: t.colors.divider, borderTopWidth: t.stroke.thin },
  tab: { width: '50%', minHeight: largeTabHeight, justifyContent: 'center', paddingHorizontal: t.spacing.xs },
  selected: { backgroundColor: t.colors.primarySubtle, borderRadius: t.radii.control },
  pressed: { backgroundColor: t.colors.primarySubtlePressed },
});
