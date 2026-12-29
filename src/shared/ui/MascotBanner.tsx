import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { mascotAssets, type MascotAssetName } from '../assets/mascot';
import { tokens as t } from '../theme/tokens';
import { AppText } from './AppText';

type Props = { pose: MascotAssetName; title: string; subtitle?: string };

export function MascotBanner({ pose, title, subtitle }: Props) {
  const { fontScale, width } = useWindowDimensions();
  const compact = width < 360 || fontScale > 1.25 || (title.length > 16 && width < 500);
  return <View style={[styles.banner, compact && styles.compact]}>
    <View style={styles.text}>
      <AppText variant="sectionTitle" style={styles.title}>{title}</AppText>
      {subtitle && <AppText variant="bodySecondary">{subtitle}</AppText>}
    </View>
    <View style={styles.fruit} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.leaf} />
      <Image source={mascotAssets[pose]} resizeMode="contain" accessible={false} style={styles.mascot} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFE7C3', padding: t.spacing.lg,
    borderRadius: t.radii.card, gap: t.spacing.md },
  compact: { flexDirection: 'column-reverse', alignItems: 'stretch' },
  text: { flexShrink: 1, gap: t.spacing.xs, minWidth: 0 },
  title: { color: '#512A1F', fontWeight: '800' },
  fruit: { width: 96, height: 96, backgroundColor: '#FFAC43', borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  leaf: { position: 'absolute', top: -5, right: 7, width: 25, height: 14, borderTopLeftRadius: 15,
    borderBottomRightRadius: 15, backgroundColor: t.colors.success, transform: [{ rotate: '-12deg' }] },
  mascot: { width: 112, height: 112 },
});
