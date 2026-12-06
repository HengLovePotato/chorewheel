import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import { useSignup } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { Logo } from '@/components/Logo';
import { Screen } from '@/components/Screen';
import { Button, Card, ErrorBanner, TextField } from '@/components/ui';
import { colors, font, space } from '@/theme';

function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

export default function SignUpScreen() {
  const { signIn } = useSession();
  const signup = useSignup();
  const [form, setForm] = useState({
    householdName: '',
    displayName: '',
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!form.householdName.trim()) next.householdName = 'Give your family a name';
    if (!form.displayName.trim()) next.displayName = 'What should the kids call you?';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email';
    if (form.password.length < 8) next.password = 'Use at least 8 characters';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      const auth = await signup.mutateAsync({
        ...form,
        email: form.email.trim(),
        timezone: deviceTimeZone(),
      });
      await signIn(auth);
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.hero}>
        <Logo size={48} />
        <Text style={font.title}>Set up your family</Text>
        <Text style={[font.body, { color: colors.textMuted, textAlign: 'center' }]}>
          You’ll be the first parent. Add the kids next — they sign in with a PIN, no email needed.
        </Text>
      </View>
      <Card>
        <TextField
          label="Family name"
          value={form.householdName}
          onChangeText={set('householdName')}
          placeholder="The Tan Family"
          error={errors.householdName}
        />
        <TextField
          label="Your name"
          value={form.displayName}
          onChangeText={set('displayName')}
          placeholder="Mum, Dad, Mei…"
          error={errors.displayName}
        />
        <TextField
          label="Email"
          value={form.email}
          onChangeText={set('email')}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          error={errors.email}
        />
        <TextField
          label="Password"
          value={form.password}
          onChangeText={set('password')}
          secureTextEntry
          autoComplete="new-password"
          hint="At least 8 characters"
          error={errors.password}
        />
        <ErrorBanner error={signup.error} />
        <Button label="Create family" onPress={submit} loading={signup.isPending} />
      </Card>
      <View style={styles.footer}>
        <Text style={font.small}>Already set up?</Text>
        <Link href="/sign-in" style={styles.link}>
          Sign in
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, marginTop: space.lg, marginBottom: space.sm },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: space.xs },
  link: { color: colors.primary, fontWeight: '700', fontSize: 13 },
});
