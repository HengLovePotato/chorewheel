import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';
import { Loading } from '@/components/ui';
import { colors } from '@/theme';

export default function AppLayout() {
  const { status } = useSession();
  if (status === 'loading') return <Loading />;
  if (status === 'signedOut') return <Redirect href="/sign-in" />;
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.bg },
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="chore-form" options={{ title: 'Chore', presentation: 'modal' }} />
      <Stack.Screen name="reward-form" options={{ title: 'New reward', presentation: 'modal' }} />
      <Stack.Screen name="member-form" options={{ title: 'Add a child', presentation: 'modal' }} />
      <Stack.Screen name="member/[id]" options={{ title: 'Points history' }} />
    </Stack>
  );
}
