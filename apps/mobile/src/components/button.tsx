import { ActivityIndicator, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/text';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Variant = 'primary' | 'brand' | 'outline' | 'ghost' | 'destructive';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  variant?: Variant;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, variant = 'primary', loading = false, disabled, style, ...rest }: ButtonProps) {
  const theme = useTheme();
  const look = {
    primary: { bg: theme.primary, fg: theme.primaryForeground, border: theme.primary },
    brand: { bg: theme.brand, fg: theme.brandForeground, border: theme.brand },
    outline: { bg: 'transparent', fg: theme.foreground, border: theme.input },
    ghost: { bg: 'transparent', fg: theme.foreground, border: 'transparent' },
    destructive: { bg: 'transparent', fg: theme.destructive, border: theme.destructive },
  }[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: loading }}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: look.bg, borderColor: look.border, opacity: inactive ? 0.55 : pressed ? 0.8 : 1 },
        style,
      ]}
      {...rest}>
      {loading ? <ActivityIndicator color={look.fg} /> : null}
      <AppText variant="label" style={[styles.title, { color: look.fg }]}>
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TouchTarget,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  title: { fontSize: 16 },
});
