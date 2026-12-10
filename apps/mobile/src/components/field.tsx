import { useState, type ReactNode, type Ref } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';

import { AppText } from '@/components/text';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Web preview only: no browser outline inside the box, whose own border and ring show focus instead.
 * Chromium draws focus outlines in "auto" style, which ignores outline-width, so it takes
 * outlineStyle "none": a value React Native's types leave out but react-native-web passes through.
 */
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : {};

type FieldProps = TextInputProps & {
  label: string;
  error?: string;
  hint?: string;
  /** Shown inside the box before the text, e.g. a currency symbol. */
  prefix?: ReactNode;
  /** Shown inside the box after the text, e.g. a show/hide toggle. */
  suffix?: ReactNode;
  size?: 'default' | 'large';
  /** The text box, e.g. to focus the first invalid field after a failed submit. */
  ref?: Ref<TextInput>;
};

export function Field({ label, error, hint, prefix, suffix, size = 'default', style, onFocus, onBlur, ref, ...input }: FieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? theme.destructive : focused ? theme.brand : theme.input;

  return (
    <View style={styles.wrap}>
      <AppText variant="label">{label}</AppText>
      <View
        style={[
          styles.box,
          size === 'large' && styles.boxLarge,
          { borderColor, backgroundColor: theme.card },
          // Focus: a second pixel of the border colour, drawn outside so nothing moves.
          focused && { boxShadow: `0px 0px 0px 1px ${borderColor}` },
        ]}>
        {prefix}
        <TextInput
          ref={ref}
          // "Email, invalid": React Native has no aria-invalid, so the label says it and the hint says why.
          aria-label={error ? `${label}, invalid` : label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={theme.mutedForeground}
          style={[styles.input, size === 'large' && styles.inputLarge, { color: theme.foreground }, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...input}
        />
        {suffix}
      </View>
      {error ? (
        <AppText variant="caption" tone="destructive" aria-live="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption">{hint}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.one + 2 },
  box: {
    minHeight: TouchTarget,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  boxLarge: { minHeight: 64 },
  // minWidth 0: on the web an <input> keeps its default width and would push the page sideways.
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: Spacing.three, ...webNoOutline },
  inputLarge: { fontSize: 30, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
