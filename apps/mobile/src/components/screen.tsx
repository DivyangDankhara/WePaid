import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = {
  children: ReactNode;
  /** Pad below the status bar (screens without a navigation header). */
  topInset?: boolean;
  /** Pull to refresh. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Content stays put under the keyboard (forms). */
  keyboard?: boolean;
};

/** A scrolling page: theme background, readable width on tablets, room for the keyboard. */
export function Screen({ children, topInset = false, onRefresh, refreshing = false, keyboard = false }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const body = (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, { paddingTop: (topInset ? insets.top : 0) + Spacing.four, paddingBottom: insets.bottom + Spacing.six }]}
      keyboardShouldPersistTaps="handled"
      // Forms: drag the page down to put the keypad away (the decimal pad has no return key).
      keyboardDismissMode={keyboard ? 'interactive' : undefined}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.mutedForeground} /> : undefined}>
      <View style={styles.column}>{children}</View>
    </ScrollView>
  );
  if (!keyboard) return body;
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {body}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: Spacing.four },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.four },
});
