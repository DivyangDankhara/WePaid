import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { ApiHousehold } from '@wepaid/core/api/client';
import { householdInput, inviteCodeInput } from '@wepaid/core/application/validation';
import { CURRENCIES, INVITE_CODE_LENGTH, TIME_ZONES } from '@wepaid/core/domain/constants';
import { canonicalTimeZone } from '@wepaid/core/domain/dates';
import { currencySymbol } from '@wepaid/core/domain/money';

import { BackButton } from '@/components/back-button';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { Field } from '@/components/field';
import { Logo } from '@/components/logo';
import { Celebration } from '@/components/onboarding/celebration';
import { ChoiceCard } from '@/components/onboarding/choice-card';
import { CodeDisplay, CodeInput } from '@/components/onboarding/code-boxes';
import { Screen } from '@/components/screen';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { api, fieldErrorsOf, messageFor } from '@/lib/api';
import { success, tap } from '@/lib/haptics';
import { shareInvite } from '@/lib/share';
import { useSession } from '@/lib/session';
import { validate, type FieldErrors } from '@/lib/validate';

type Step =
  | { name: 'choose' }
  | { name: 'join' }
  | { name: 'create' }
  | { name: 'joined'; household: ApiHousehold }
  | { name: 'created'; household: ApiHousehold };

/**
 * Signed in, no household yet: join one with a code or start one. Ends on a celebration, and the
 * app only moves on to Home when the person taps through, so a new owner sees the code to share first.
 */
export default function OnboardingScreen() {
  const { me, refresh, signOut } = useSession();
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [finishing, setFinishing] = useState(false);
  const firstName = me?.user.name.trim().split(/\s+/)[0] || 'there';

  const choose = () => setStep({ name: 'choose' });
  // Reading /me again finds the household, and the router moves to Home by itself.
  const finish = async () => {
    setFinishing(true);
    await refresh();
    setFinishing(false);
  };

  return (
    <Screen topInset keyboard>
      <Animated.View key={step.name} entering={FadeInDown.duration(320)} style={styles.step}>
        {step.name === 'choose' ? (
          <>
            <Logo size={44} />
            <View style={styles.heading}>
              <AppText variant="title" style={styles.title} accessibilityRole="header">
                Hi {firstName} 👋
              </AppText>
              <AppText variant="muted" style={styles.lead}>
                WePaid works per household: the people who share the car, the kitchen and the bills. Let’s get you into yours.
              </AppText>
            </View>
            <ChoiceCard
              emoji="🔑"
              title="Join your household"
              description="Someone already set it up? Enter the code they shared."
              onPress={() => {
                tap();
                setStep({ name: 'join' });
              }}
            />
            <ChoiceCard
              emoji="🏡"
              title="Start a new household"
              description="Be the first one here. You’ll get a code to invite everyone."
              onPress={() => {
                tap();
                setStep({ name: 'create' });
              }}
            />
            <View style={styles.signedIn}>
              <AppText variant="caption">Signed in as {me?.user.email}</AppText>
              <Button title="Use another account" variant="ghost" onPress={signOut} />
            </View>
          </>
        ) : null}

        {step.name === 'join' ? (
          <JoinStep onBack={choose} onJoined={(household) => setStep({ name: 'joined', household })} />
        ) : null}

        {step.name === 'create' ? (
          <CreateStep onBack={choose} onCreated={(household) => setStep({ name: 'created', household })} />
        ) : null}

        {step.name === 'joined' ? (
          <Celebration
            emoji="🎉"
            title={`You’re in ${step.household.name}`}
            description="Everything the household records shows up on Home. When you pay for something you share, add it in a few taps.">
            <Button title="Go to Home" variant="brand" onPress={finish} loading={finishing} />
          </Celebration>
        ) : null}

        {step.name === 'created' ? (
          <Celebration
            title={`${step.household.name} is ready`}
            description="Now invite the people you share costs with. They create an account and enter this code.">
            <View style={styles.inviteCard}>
              <AppText variant="caption" style={styles.center}>
                Invite code
              </AppText>
              <CodeDisplay code={step.household.inviteCode} />
            </View>
            <Button title="Share the invite" variant="brand" onPress={() => shareInvite(step.household)} />
            <Button title="Go to Home" variant="outline" onPress={finish} loading={finishing} />
          </Celebration>
        ) : null}
      </Animated.View>
    </Screen>
  );
}

function JoinStep({ onBack, onJoined }: { onBack: () => void; onJoined: (household: ApiHousehold) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const checked = validate(inviteCodeInput, { code });
    if (!checked.ok) return setError(checked.errors.code);
    setError(undefined);
    setBusy(true);
    try {
      const { household } = await api.household.join(code);
      success();
      onJoined(household);
    } catch (e) {
      setError(fieldErrorsOf(e).code ?? messageFor(e));
      setBusy(false);
    }
  };

  return (
    <>
      <BackButton onPress={onBack} />
      <View style={styles.heading}>
        <AppText variant="title" style={styles.title} accessibilityRole="header">
          Enter your invite code
        </AppText>
        <AppText variant="muted" style={styles.lead}>
          Whoever set up the household finds it under Account. Pasting it straight from a message works too.
        </AppText>
      </View>
      <CodeInput
        value={code}
        onChange={(c) => {
          setCode(c);
          setError(undefined);
        }}
        onSubmit={submit}
        error={error}
        autoFocus
      />
      <Button title="Join household" variant="brand" onPress={submit} loading={busy} disabled={code.length < INVITE_CODE_LENGTH} />
    </>
  );
}

/** This phone's IANA zone under its current name; undefined lets the server use its default. */
function deviceTimeZone(): string | undefined {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone ? canonicalTimeZone(zone) : undefined;
  } catch {
    return undefined;
  }
}

function CreateStep({ onBack, onCreated }: { onBack: () => void; onCreated: (household: ApiHousehold) => void }) {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<string>('INR');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const zone = deviceTimeZone();
  const zoneLabel = TIME_ZONES.find((z) => z.id === zone)?.label ?? zone ?? 'India (IST)';

  const submit = async () => {
    setProblem(null);
    // The household's "today" follows the phone of whoever sets it up; the owner can change it on the web.
    const input = { name, currency, timeZone: zone };
    const checked = validate(householdInput, input);
    if (!checked.ok) return setErrors(checked.errors);
    setErrors({});
    setBusy(true);
    try {
      const { household } = await api.household.create(input);
      success();
      onCreated(household);
    } catch (e) {
      setErrors(fieldErrorsOf(e));
      setProblem(messageFor(e));
      setBusy(false);
    }
  };

  return (
    <>
      <BackButton onPress={onBack} />
      <View style={styles.heading}>
        <AppText variant="title" style={styles.title} accessibilityRole="header">
          Start your household
        </AppText>
        <AppText variant="muted" style={styles.lead}>
          Give it a name everyone will recognise. You can change it later.
        </AppText>
      </View>
      <Field label="Household name" value={name} onChangeText={setName} placeholder="e.g. 12B Rosewood, The Sharmas" autoFocus error={errors.name} />
      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Currency">
        <AppText variant="label">Currency</AppText>
        <View style={styles.chips}>
          {CURRENCIES.map((c) => {
            const symbol = currencySymbol(c.code);
            return (
              <Chip
                key={c.code}
                label={symbol === c.code ? c.code : `${symbol}  ${c.code}`}
                accessibilityLabel={c.label}
                selected={currency === c.code}
                onPress={() => setCurrency(c.code)}
              />
            );
          })}
        </View>
        <AppText variant="caption">
          Every amount uses this currency. “Today” follows {zoneLabel}, this phone’s time zone.
        </AppText>
      </View>
      {problem && !Object.values(errors).some(Boolean) ? (
        <AppText variant="muted" tone="destructive">
          {problem}
        </AppText>
      ) : null}
      <Button title="Create household" variant="brand" onPress={submit} loading={busy} />
    </>
  );
}

const styles = StyleSheet.create({
  step: { gap: Spacing.five },
  heading: { gap: Spacing.two },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700' },
  lead: { fontSize: 16, lineHeight: 23 },
  signedIn: { alignItems: 'center', gap: Spacing.one, marginTop: Spacing.two },
  group: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  inviteCard: { gap: Spacing.two, alignItems: 'center' },
  center: { textAlign: 'center' },
});
