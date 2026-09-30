import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { signUpInput } from '@wepaid/core/application/validation';

import { BackButton } from '@/components/back-button';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Logo } from '@/components/logo';
import { PasswordToggle } from '@/components/password-toggle';
import { Screen } from '@/components/screen';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { fieldErrorsOf, messageFor } from '@/lib/api';
import { useSession } from '@/lib/session';
import { validate, type FieldErrors } from '@/lib/validate';

export default function SignUpScreen() {
  const { signUp } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setProblem(null);
    const checked = validate(signUpInput, { name, email: email.trim(), password });
    if (!checked.ok) return setErrors(checked.errors);
    setErrors({});
    setBusy(true);
    try {
      await signUp(checked.data.name, checked.data.email, checked.data.password);
    } catch (error) {
      setErrors(fieldErrorsOf(error));
      setProblem(messageFor(error));
      setBusy(false);
    }
  };

  return (
    <Screen topInset keyboard>
      <BackButton />
      <Animated.View entering={FadeInDown.delay(40).springify()} style={styles.header}>
        <Logo size={52} />
        <AppText variant="title" style={styles.title} accessibilityRole="header">
          Create your account
        </AppText>
        <AppText variant="muted" style={styles.lead}>
          It takes a minute. Next, you join your household or start one.
        </AppText>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(120).springify()} style={styles.form}>
        <Field
          label="Your name"
          value={name}
          onChangeText={setName}
          autoComplete="name"
          textContentType="name"
          placeholder="What the household calls you"
          error={errors.name}
        />
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          placeholder="you@example.com"
          error={errors.email}
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoComplete="new-password"
          textContentType="newPassword"
          hint="At least 8 characters."
          onSubmitEditing={submit}
          error={errors.password}
          suffix={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
        />
        {problem && !Object.values(errors).some(Boolean) ? (
          <AppText variant="muted" tone="destructive" accessibilityLiveRegion="assertive">
            {problem}
          </AppText>
        ) : null}
        <Button title="Create account" variant="brand" onPress={submit} loading={busy} />
      </Animated.View>

      <View style={styles.footer}>
        <Link href="/sign-in" replace style={styles.link}>
          <AppText variant="muted">
            Already have an account? <AppText variant="muted" tone="brand" style={styles.strong}>Sign in</AppText>
          </AppText>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.two, marginTop: Spacing.five },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700', marginTop: Spacing.three },
  lead: { fontSize: 16, lineHeight: 23 },
  form: { gap: Spacing.four, marginTop: Spacing.two },
  footer: { alignItems: 'center' },
  link: { paddingVertical: Spacing.three },
  strong: { fontWeight: '600' },
});
