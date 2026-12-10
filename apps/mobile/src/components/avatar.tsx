import { StyleSheet, View } from 'react-native';

import { inkOn } from '@wepaid/core/domain/colors';

import { AppText } from '@/components/text';

/** A member's initial on their colour, in whichever ink reaches 4.5:1 on it (the same rule as the web). */
export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
      <AppText style={[styles.initial, { color: inkOn(color), fontSize: size * 0.45 }]}>{name.trim().charAt(0).toUpperCase() || '?'}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontWeight: '600' },
});
