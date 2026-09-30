import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { normalizeInviteCode } from '@wepaid/core/application/validation';
import { INVITE_CODE_LENGTH } from '@wepaid/core/domain/constants';

import { AppText } from '@/components/text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const halves = (code: string) => [code.slice(0, 4).padEnd(4, ' '), code.slice(4, 8).padEnd(4, ' ')];

/** Eight letter boxes, in two groups of four like the web shows the code (ABCD 2345). */
function Boxes({ code, active, error }: { code: string; active?: number; error?: boolean }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  // Eight boxes, the gaps and the page margins fit even a narrow (360 pt) phone.
  const size = Math.max(28, Math.min(40, Math.floor((Math.min(width, 480) - 48 - 14 - 36) / 8)));
  return (
    <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {halves(code).map((half, h) => (
        <View key={h} style={styles.group}>
          {[...half].map((ch, i) => {
            const index = h * 4 + i;
            const current = index === active;
            return (
              <View
                key={index}
                style={[
                  styles.box,
                  {
                    width: size,
                    height: size * 1.3,
                    backgroundColor: theme.card,
                    borderColor: error ? theme.destructive : current ? theme.brand : ch.trim() ? theme.input : theme.border,
                    borderWidth: current ? 2 : 1,
                  },
                ]}>
                <AppText style={[styles.char, { color: theme.foreground }]}>{ch.trim()}</AppText>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

type InputProps = { value: string; onChange: (code: string) => void; onSubmit?: () => void; error?: string; autoFocus?: boolean };

/**
 * The invite code, one box per character. One hidden text field takes the typing, so pasting a whole
 * code from chat works; it is cleaned like the server does ("gb3r–uy6y" → GB3RUY6Y).
 */
export function CodeInput({ value, onChange, onSubmit, error, autoFocus }: InputProps) {
  const input = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Pressable onPress={() => input.current?.focus()} accessible={false}>
        <Boxes code={value} active={focused ? Math.min(value.length, INVITE_CODE_LENGTH - 1) : undefined} error={!!error} />
        <TextInput
          ref={input}
          value={value}
          onChangeText={(t) => onChange(normalizeInviteCode(t).slice(0, INVITE_CODE_LENGTH))}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          returnKeyType="go"
          accessibilityLabel="Invite code"
          accessibilityHint="Eight letters and numbers. Pasting the whole code works."
          caretHidden
          style={styles.hidden}
        />
      </Pressable>
      {error ? (
        <AppText variant="caption" tone="destructive" style={styles.center} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

/** The same boxes, read-only: showing a household's code to share. */
export function CodeDisplay({ code }: { code: string }) {
  return (
    <View accessible accessibilityLabel={`Invite code ${code.split('').join(' ')}`}>
      <Boxes code={code} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  group: { flexDirection: 'row', gap: 6 },
  box: { borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  char: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  // Covers the boxes, so a tap anywhere focuses it; invisible but still focusable (web included).
  hidden: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.011,
    color: 'transparent',
    backgroundColor: 'transparent',
    borderWidth: 0,
    fontSize: 16,
  },
  center: { textAlign: 'center' },
});
