import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { Mark } from '@/components/logo';
import { AppText } from '@/components/text';
import { FloatShadow, HeroGradient, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Props = { title: string; description: string; emoji?: string; children?: ReactNode };

/** "You're in" / "It's ready": a big badge that pops in, then the words, then what to do next. */
export function Celebration({ title, description, emoji, children }: Props) {
  const scheme = useColorScheme();
  return (
    <View style={styles.wrap}>
      <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.badgeShadow, FloatShadow]}>
        <LinearGradient colors={HeroGradient[scheme === 'dark' ? 'dark' : 'light']} style={styles.badge}>
          {emoji ? <AppText style={styles.emoji}>{emoji}</AppText> : <Mark size={64} color="#ffffff" />}
        </LinearGradient>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(180).springify()} style={styles.text}>
        <AppText variant="title" style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
          {title}
        </AppText>
        <AppText variant="muted" style={styles.description}>
          {description}
        </AppText>
      </Animated.View>
      {children ? (
        <Animated.View entering={FadeInDown.delay(320).springify()} style={styles.children}>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: Spacing.five, paddingTop: Spacing.five },
  badgeShadow: { borderRadius: 40 },
  badge: { width: 112, height: 112, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 56, lineHeight: 68 },
  text: { alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', textAlign: 'center' },
  description: { fontSize: 16, lineHeight: 23, textAlign: 'center' },
  children: { alignSelf: 'stretch', gap: Spacing.three },
});
