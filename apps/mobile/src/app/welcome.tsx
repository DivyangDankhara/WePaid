import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Button } from '@/components/button';
import { Logo } from '@/components/logo';
import { QuickAdd, SharedThings, WhoPaid } from '@/components/onboarding/illustrations';
import { AppText } from '@/components/text';
import { HeroGradient, MaxContentWidth, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

const SLIDES = [
  {
    key: 'things',
    Picture: SharedThings,
    title: 'Everything your home shares, in one place',
    body: 'The car, the kitchen, the geyser. Every expense belongs to one of them, so you see what each really costs.',
  },
  {
    key: 'add',
    Picture: QuickAdd,
    title: 'Whoever pays adds it in seconds',
    body: 'Amount, item, done. Everyone in the household sees it straight away, at the petrol pump or the shop.',
  },
  {
    key: 'paid',
    Picture: WhoPaid,
    title: 'Always know who paid',
    body: 'See what each person has put into the house this month, so nobody has to keep score in their head.',
  },
] as const;

/** The first thing a signed-out person sees: what WePaid is for, in three swipes. */
export default function WelcomeScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // Expo pre-renders the web page in Node, where the window measures 0 × 0: dividing by it gave NaN styles.
  const width = window.width || 390;
  const height = window.height || 844;
  const scrollX = useSharedValue(0);
  // Slides animate in the first time they are reached, not all at once off-screen.
  const [reached, setReached] = useState(0);

  const heroHeight = Math.min(Math.max(height * 0.5, 360), 470);
  const pictureScale = Math.min(1, (width - Spacing.five) / 310);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.set(e.contentOffset.x);
  });
  useAnimatedReaction(
    () => Math.round(scrollX.get() / width),
    (page, previous) => {
      if (page !== previous) scheduleOnRN(setReached, page);
    },
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <LinearGradient
        colors={HeroGradient[scheme === 'dark' ? 'dark' : 'light']}
        style={[styles.hero, { height: heroHeight }]}
      />
      <Animated.ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        accessibilityLabel="What WePaid does"
        style={styles.pager}>
        {SLIDES.map(({ key, Picture, title, body }, i) => (
          <View key={key} style={{ width }}>
            <View style={[styles.picture, { height: heroHeight, paddingTop: insets.top + 48 }]}>
              <View style={{ transform: [{ scale: pictureScale }] }}>{i <= reached ? <Picture /> : null}</View>
            </View>
            <View style={styles.copy}>
              <AppText variant="title" style={styles.title} accessibilityRole="header">
                {title}
              </AppText>
              <AppText variant="muted" style={styles.body}>
                {body}
              </AppText>
            </View>
          </View>
        ))}
      </Animated.ScrollView>

      <View style={[styles.brand, { top: insets.top + Spacing.three }]}>
        <Logo inverted withText size={32} />
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.four }]}>
        <View style={styles.dots} accessible accessibilityLabel={`Slide ${reached + 1} of ${SLIDES.length}. Swipe for more.`}>
          {SLIDES.map((s, i) => (
            <Dot key={s.key} index={i} scrollX={scrollX} width={width} color={theme.brand} idle={theme.input} />
          ))}
        </View>
        <Button title="Get started" variant="brand" onPress={() => router.push('/sign-up')} />
        <Button title="I already have an account" variant="ghost" onPress={() => router.push('/sign-in')} />
      </View>
    </View>
  );
}

/**
 * Grows into a pill as its slide comes into view. The other dots are in the input-border colour
 * (3:1 on the page), not a faded brand that read at 1.4:1.
 */
function Dot({ index, scrollX, width, color, idle }: { index: number; scrollX: SharedValue<number>; width: number; color: string; idle: string }) {
  const style = useAnimatedStyle(() => {
    const distance = width > 0 ? Math.abs(scrollX.get() / width - index) : index === 0 ? 0 : 1;
    return {
      width: interpolate(distance, [0, 1], [24, 8], Extrapolation.CLAMP),
      backgroundColor: interpolateColor(Math.min(distance, 1), [0, 1], [color, idle]),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: { position: 'absolute', top: 0, left: 0, right: 0, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  pager: { flex: 1 },
  picture: { alignItems: 'center', justifyContent: 'center' },
  copy: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.five,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  title: { textAlign: 'center', fontSize: 26, lineHeight: 32, fontWeight: '700' },
  body: { textAlign: 'center', fontSize: 16, lineHeight: 23 },
  brand: { position: 'absolute', left: Spacing.five },
  footer: {
    paddingHorizontal: Spacing.five,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: Spacing.three },
  dot: { height: 8, borderRadius: 4 },
});
