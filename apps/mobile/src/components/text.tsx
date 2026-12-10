import { StyleSheet, Text, type TextProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'muted' | 'caption';
type Tone = 'default' | 'muted' | 'brand' | 'positive' | 'negative' | 'destructive';

export type AppTextProps = TextProps & {
  variant?: Variant;
  tone?: Tone;
  /** Tabular figures, for amounts that line up. */
  numeric?: boolean;
};

export function AppText({ variant = 'body', tone, numeric, style, ...rest }: AppTextProps) {
  const theme = useTheme();
  const resolvedTone = tone ?? (variant === 'muted' || variant === 'caption' ? 'muted' : 'default');
  const color = {
    default: theme.foreground,
    muted: theme.mutedForeground,
    brand: theme.brandText,
    positive: theme.positive,
    negative: theme.negative,
    destructive: theme.destructive,
  }[resolvedTone];
  return (
    <Text
      style={[styles[variant], { color }, numeric && styles.numeric, style]}
      maxFontSizeMultiplier={variant === 'display' ? 1.4 : 2}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  display: { fontSize: 36, lineHeight: 42, fontWeight: '700', letterSpacing: -0.5 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22 },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '500' },
  muted: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 12, lineHeight: 16 },
  numeric: { fontVariant: ['tabular-nums'] },
});
