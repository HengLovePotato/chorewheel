import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { useApprovals } from '@/api/hooks';
import { useSignedInSession } from '@/auth/session';
import { colors } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
function icon(name: IconName) {
  return function TabBarIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };
}

export default function TabsLayout() {
  const { isParent } = useSignedInSession();
  const approvals = useApprovals(isParent);
  const waiting = (approvals.data?.tasks.length ?? 0) + (approvals.data?.redemptions.length ?? 0);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="today" options={{ title: 'Today', tabBarIcon: icon('sunny-outline') }} />
      <Tabs.Screen
        name="chores"
        options={{
          title: 'Chores',
          tabBarIcon: icon('sync-outline'),
          href: isParent ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="approvals"
        options={{
          title: 'Approvals',
          tabBarIcon: icon('checkmark-done-outline'),
          tabBarBadge: waiting > 0 ? waiting : undefined,
          href: isParent ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="rewards"
        options={{ title: 'Rewards', tabBarIcon: icon('gift-outline') }}
      />
      <Tabs.Screen
        name="family"
        options={{ title: 'Family', tabBarIcon: icon('people-outline') }}
      />
    </Tabs>
  );
}
