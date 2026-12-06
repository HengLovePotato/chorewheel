import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import { useKidLogin, useLogin } from '@/api/hooks';
import { useSession } from '@/auth/session';
import { Logo } from '@/components/Logo';
import { Screen } from '@/components/Screen';
import { Button, Card, ErrorBanner, Segmented, TextField } from '@/components/ui';
import { colors, font, space } from '@/theme';

type Mode = 'parent' | 'kid';

export default function SignInScreen() {
  const { signIn } = useSession();
  const [mode, setMode] = useState<Mode>('parent');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const login = useLogin();
  const kidLogin = useKidLogin();
  const active = mode === 'parent' ? login : kidLogin;

  const submit = async () => {
    const next: Record<string, string> = {};
    if (mode === 'parent') {
      if (!email.trim()) next.email = 'Enter your email';
      if (!password) next.password = 'Enter your password';
    } else {
      if (!code.trim()) next.inviteCode = 'Ask a parent for the family code';
      if (!name.trim()) next.displayName = 'Enter your name';
      if (!/^\d{4}$/.test(pin)) next.pin = 'Your PIN is 4 numbers';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      const auth =
        mode === 'parent'
          ? await login.mutateAsync({ email: email.trim(), password })
          : await kidLogin.mutateAsync({
              inviteCode: code.trim(),
              displayName: name.trim(),
              pin,
            });
      await signIn(auth);
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.hero}>
        <Logo size={64} />
        <Text style={[font.title, { textAlign: 'center' }]}>Chorewheel</Text>
        <Text style={[font.body, styles.tagline]}>
          Fair chore rotations, quick check-offs and rewards worth saving for.
        </Text>
      </View>

      <Card>
        <Segmented
          options={[
            { value: 'parent', label: 'I’m a parent' },
            { value: 'kid', label: 'I’m a kid' },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setErrors({});
            login.reset();
            kidLogin.reset();
          }}
        />
        {mode === 'parent' ? (
          <>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
              error={errors.email}
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              error={errors.password}
              onSubmitEditing={submit}
            />
          </>
        ) : (
          <>
            <TextField
              label="Family code"
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase())}
              autoCapitalize="characters"
              placeholder="MAPLE-2026"
              error={errors.inviteCode}
            />
            <TextField
              label="Your name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              error={errors.displayName}
            />
            <TextField
              label="PIN"
              value={pin}
              onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              placeholder="4 numbers"
              error={errors.pin}
              onSubmitEditing={submit}
            />
          </>
        )}
        <ErrorBanner error={active.error} />
        <Button label="Sign in" onPress={submit} loading={active.isPending} />
      </Card>

      {mode === 'parent' ? (
        <View style={styles.footer}>
          <Text style={font.small}>New here?</Text>
          <Link href="/sign-up" style={styles.link}>
            Set up your family
          </Link>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, marginTop: space.xl, marginBottom: space.md },
  tagline: { textAlign: 'center', color: colors.textMuted, maxWidth: 320 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: space.xs },
  link: { color: colors.primary, fontWeight: '700', fontSize: 13 },
});
