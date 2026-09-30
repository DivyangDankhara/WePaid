import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/text';

/** "Show" / "Hide" inside a password field: typing a password on a phone keyboard is error-prone. */
export function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      onPress={onToggle}
      hitSlop={10}
      style={styles.toggle}>
      <AppText variant="label" tone="brand">
        {visible ? 'Hide' : 'Show'}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: { paddingVertical: 8, paddingHorizontal: 4 },
});
