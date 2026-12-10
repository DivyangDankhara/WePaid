import { useEffect, type ReactNode } from 'react';
import { inkOn } from '@wepaid/core/domain/colors';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { MEMBER_COLORS } from '@wepaid/core/domain/constants';

import { AppText } from '@/components/text';
import { FloatShadow } from '@/constants/theme';

/**
 * The welcome slides' pictures, drawn with views: sample cards floating on the orange hero.
 * They are decoration (hidden from screen readers); the slide's title and text carry the meaning.
 * Fixed light colours on purpose: they are paper cards on an orange background in both themes.
 */
const ink = { text: '#0a0a0a', muted: '#696969', positive: '#007f43', negative: '#cc272e', soft: '#f5f5f5' };

/** Bobs gently up and down, unless the person asked for less motion. */
function Float({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    const half = { duration: 1400, easing: Easing.inOut(Easing.sin) };
    y.set(withDelay(delay, withRepeat(withSequence(withTiming(-7, half), withTiming(0, half)), -1)));
  }, [reduce, delay, y]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return <Animated.View style={[style, bob]}>{children}</Animated.View>;
}

const TILES = [
  { emoji: '🚗', size: 70, left: 18, top: 18, rotate: '-8deg', delay: 0 },
  { emoji: '🍳', size: 62, left: 214, top: 6, rotate: '7deg', delay: 300 },
  { emoji: '🚿', size: 58, left: 236, top: 128, rotate: '-5deg', delay: 600 },
  { emoji: '🏍️', size: 60, left: 8, top: 150, rotate: '6deg', delay: 900 },
  { emoji: '🫧', size: 52, left: 150, top: 190, rotate: '-10deg', delay: 1200 },
] as const;

/** Slide 1: the things a household shares, around the home. */
export function SharedThings() {
  return (
    <View style={styles.stage} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {TILES.map((t, i) => (
        <Animated.View
          key={t.emoji}
          entering={ZoomIn.delay(120 + i * 70).springify()}
          style={[styles.abs, { left: t.left, top: t.top, transform: [{ rotate: t.rotate }] }]}>
          <Float delay={t.delay} style={[styles.tile, FloatShadow, { width: t.size, height: t.size, borderRadius: t.size * 0.3 }]}>
            <AppText style={{ fontSize: t.size * 0.48, lineHeight: t.size * 0.62 }}>{t.emoji}</AppText>
          </Float>
        </Animated.View>
      ))}
      <Animated.View entering={ZoomIn.springify()} style={[styles.abs, styles.home, FloatShadow]}>
        <AppText style={styles.homeEmoji}>🏠</AppText>
        <AppText style={[styles.homeLabel, { color: ink.text }]}>Home</AppText>
      </Animated.View>
    </View>
  );
}

function MiniExpense({ emoji, title, who, amount, style }: { emoji: string; title: string; who: string; amount: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, FloatShadow, style]}>
      <View style={styles.cardEmoji}>
        <AppText style={styles.cardEmojiText}>{emoji}</AppText>
      </View>
      <View style={styles.flex}>
        <AppText style={[styles.cardTitle, { color: ink.text }]}>{title}</AppText>
        <AppText style={[styles.cardSub, { color: ink.muted }]}>{who}</AppText>
      </View>
      <AppText style={[styles.cardAmount, { color: ink.text }]}>{amount}</AppText>
    </View>
  );
}

/** Slide 2: whoever paid records it; it's in the list at once. */
export function QuickAdd() {
  return (
    <View style={styles.stage} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View entering={FadeInDown.delay(80).springify()} style={[styles.abs, { top: 30, left: 26, transform: [{ rotate: '-5deg' }] }]}>
        <MiniExpense emoji="🍳" title="Kitchen · Groceries" who="Sam paid" amount="₹942" style={{ opacity: 0.92 }} />
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(260).springify()} style={[styles.abs, { top: 112, left: 10 }]}>
        <Float>
          <MiniExpense emoji="🚗" title="Car · Fuel" who="Priya paid · Today" amount="₹1,500" />
        </Float>
      </Animated.View>
      <Animated.View entering={ZoomIn.delay(620).springify()} style={[styles.abs, styles.added, FloatShadow]}>
        <AppText style={styles.addedText}>✓ Added</AppText>
      </Animated.View>
    </View>
  );
}

// "You" is Asha: the app shows your own row as "You" with your own initial.
// Household spending is not split: the slide shows who paid and their part of the month, as Home does.
const PEOPLE = [
  { name: 'Sam', initial: 'S', color: MEMBER_COLORS[1], paid: '₹8,229', note: '46% of it' },
  { name: 'You', initial: 'A', color: MEMBER_COLORS[0], paid: '₹6,261', note: '35% of it' },
  { name: 'Priya', initial: 'P', color: MEMBER_COLORS[2], paid: '₹3,268', note: '18% of it' },
] as const;

/** Slide 3: who paid what this month, so nobody has to keep score in their head. */
export function WhoPaid() {
  return (
    <View style={styles.stage} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View entering={FadeInDown.delay(80).springify()} style={[styles.abs, styles.people, FloatShadow]}>
        <AppText style={[styles.peopleHead, { color: ink.muted }]}>September · ₹17,758</AppText>
        {PEOPLE.map((p, i) => (
          <Animated.View key={p.name} entering={FadeInDown.delay(220 + i * 110).springify()} style={styles.person}>
            <View style={[styles.avatar, { backgroundColor: p.color }]}>
              <AppText style={[styles.avatarText, { color: inkOn(p.color) }]}>{p.initial}</AppText>
            </View>
            <AppText style={[styles.personName, { color: ink.text }]}>{p.name}</AppText>
            <View style={styles.personDelta}>
              <AppText style={[styles.deltaText, { color: ink.text }]}>{p.paid}</AppText>
              <AppText style={[styles.deltaNote, { color: ink.muted }]}>{p.note}</AppText>
            </View>
          </Animated.View>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { width: 310, height: 260 },
  abs: { position: 'absolute' },
  flex: { flex: 1 },
  tile: { backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  home: {
    left: 105,
    top: 70,
    width: 104,
    height: 112,
    borderRadius: 30,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  homeEmoji: { fontSize: 50, lineHeight: 62 },
  homeLabel: { fontSize: 13, fontWeight: '600' },
  card: {
    width: 290,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#ffffff',
  },
  cardEmoji: { width: 44, height: 44, borderRadius: 12, backgroundColor: ink.soft, alignItems: 'center', justifyContent: 'center' },
  cardEmojiText: { fontSize: 22, lineHeight: 28 },
  cardTitle: { fontSize: 15, fontWeight: '600' },
  cardSub: { fontSize: 12, marginTop: 2 },
  cardAmount: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  added: {
    top: 92,
    right: 0,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#007f43',
  },
  addedText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  people: { top: 16, left: 10, width: 290, padding: 16, borderRadius: 20, backgroundColor: '#ffffff', gap: 12 },
  peopleHead: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700', fontSize: 15 },
  personName: { flex: 1, fontSize: 15, fontWeight: '600' },
  personDelta: { alignItems: 'flex-end' },
  deltaText: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  deltaNote: { fontSize: 12 },
});
