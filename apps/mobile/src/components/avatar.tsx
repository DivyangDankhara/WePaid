import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/text';

/** A member's initial on their colour (the colours are chosen for white text, as on the web). */
export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
      <AppText style={[styles.initial, { fontSize: size * 0.45 }]}>{name.trim().charAt(0).toUpperCase() || '?'}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#ffffff', fontWeight: '600' },
});
