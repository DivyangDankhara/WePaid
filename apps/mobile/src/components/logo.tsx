import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/text';
import { useTheme } from '@/hooks/use-theme';

/** A roof over a tick: the house, paid for. The web's mark (src/ui/web/components/app/logo.tsx). */
export function Mark({ size = 24, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M5 15.5 16 6.5l11 9" />
      <Path d="m10.5 20.5 4.5 4.5 8-8" />
    </Svg>
  );
}

type LogoProps = {
  size?: number;
  /** White tile with an orange mark, for use on the orange hero. */
  inverted?: boolean;
  withText?: boolean;
};

export function Logo({ size = 40, inverted = false, withText = false }: LogoProps) {
  const theme = useTheme();
  const tile = inverted ? '#ffffff' : theme.brand;
  const mark = inverted ? '#e5602c' : theme.brandForeground;
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="WePaid">
      <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.28, backgroundColor: tile }]}>
        <Mark size={size * 0.66} color={mark} />
      </View>
      {withText ? (
        <AppText style={[styles.word, { fontSize: size * 0.55, color: inverted ? '#ffffff' : theme.foreground }]}>WePaid</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { alignItems: 'center', justifyContent: 'center' },
  word: { fontWeight: '700', letterSpacing: -0.3 },
});
