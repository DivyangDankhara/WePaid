import { Link, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { signInInput } from '@wepaid/core/application/validation';

import { BackButton } from '@/components/back-button';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Logo } from '@/components/logo';
import { PasswordToggle } from '@/components/password-toggle';
import { Screen } from '@/components/screen';
import { Problem } from '@/components/states';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { messageFor } from '@/lib/api';
import { focusFirstError } from '@/lib/focus-first-error';
import { useSession } from '@/lib/session';
import { validate, type FieldErrors } from '@/lib/validate';

export default function SignInScreen() {
  const { signIn } = useSession();
  // From sign-up's "Sign in instead": the email typed there.
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const submit = async () => {
    setProblem(null);
    const checked = validate(signInInput, { email: email.trim(), password });
    if (!checked.ok) {
      setErrors(checked.errors);
      focusFirstError([['email', emailRef], ['password', passwordRef]], checked.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await signIn(checked.data.email, checked.data.password);
      // The session moves on to onboarding or Home by itself.
    } catch (error) {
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
          Welcome back
        </AppText>
        <AppText variant="muted" style={styles.lead}>
          Sign in to see what your household has spent this month.
        </AppText>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(120).springify()} style={styles.form}>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          ref={emailRef}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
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
          ref={passwordRef}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="current-password"
          textContentType="password"
          onSubmitEditing={submit}
          error={errors.password}
          suffix={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
        />
        <Problem>{problem}</Problem>
        <Button title="Sign in" variant="brand" onPress={submit} loading={busy} />
      </Animated.View>

      <View style={styles.footer}>
        <Link href="/sign-up" replace style={styles.link}>
          <AppText variant="muted">
            New to WePaid? <AppText variant="muted" tone="brand" style={styles.strong}>Create an account</AppText>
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
