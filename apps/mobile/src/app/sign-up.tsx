import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { signUpInput } from '@wepaid/core/application/validation';

import { BackButton } from '@/components/back-button';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Logo } from '@/components/logo';
import { PasswordToggle } from '@/components/password-toggle';
import { Screen } from '@/components/screen';
import { Problem } from '@/components/states';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { ApiClientError } from '@wepaid/core/api/client';

import { fieldErrorsOf, messageFor } from '@/lib/api';
import { focusFirstError } from '@/lib/focus-first-error';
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
  // Someone who already has an account: said on the Email field, with a way to sign in instead (as on the web).
  const [emailTaken, setEmailTaken] = useState(false);
  const nameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const fields: Parameters<typeof focusFirstError>[0] = [
    ['name', nameRef],
    ['email', emailRef],
    ['password', passwordRef],
  ];

  const submit = async () => {
    setProblem(null);
    setEmailTaken(false);
    const checked = validate(signUpInput, { name, email: email.trim(), password });
    if (!checked.ok) {
      setErrors(checked.errors);
      focusFirstError(fields, checked.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await signUp(checked.data.name, checked.data.email, checked.data.password);
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiClientError && (error.code === 'USER_ALREADY_EXISTS' || error.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL')) {
        const taken = { email: 'An account with this email already exists.' };
        setEmailTaken(true);
        setErrors(taken);
        focusFirstError(fields, taken);
        return;
      }
      const fieldErrors = fieldErrorsOf(error);
      setErrors(fieldErrors);
      setProblem(messageFor(error));
      focusFirstError(fields, fieldErrors);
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
          ref={nameRef}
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
        {emailTaken ? (
          <Link href={{ pathname: '/sign-in', params: { email: email.trim() } }} replace style={styles.taken}>
            <AppText variant="label" tone="brand">
              Sign in instead
            </AppText>
          </Link>
        ) : null}
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          ref={passwordRef}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="new-password"
          textContentType="newPassword"
          hint="At least 8 characters."
          onSubmitEditing={submit}
          error={errors.password}
          suffix={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
        />
        <Problem>{problem && !Object.values(errors).some(Boolean) ? problem : null}</Problem>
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
  taken: { alignSelf: 'flex-start', paddingVertical: Spacing.two, marginTop: -Spacing.two },
  strong: { fontWeight: '600' },
});
