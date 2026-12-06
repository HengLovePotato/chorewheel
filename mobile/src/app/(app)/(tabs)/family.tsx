import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useHousehold } from '@/api/hooks';
import { useSession, useSignedInSession } from '@/auth/session';
import { Screen } from '@/components/Screen';
import { Avatar, Button, Card, ErrorBanner, Loading, Pill, SectionTitle } from '@/components/ui';
import { points } from '@/lib/format';
import { colors, font, radius, space } from '@/theme';

export default function FamilyScreen() {
  const { member, isParent } = useSignedInSession();
  const { signOut } = useSession();
  const household = useHousehold();
  const data = household.data;
  const kids = data?.members.filter((m) => m.role === 'child') ?? [];
  const parents = data?.members.filter((m) => m.role === 'parent') ?? [];

  return (
    <Screen
      title={data?.household.name ?? 'Family'}
      refreshing={household.isRefetching}
      onRefresh={() => void household.refetch()}
    >
      <ErrorBanner error={household.error} />
      {household.isPending ? <Loading /> : null}

      {isParent && data ? (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
          <Text style={font.label}>Family code for kids’ sign-in</Text>
          <Text style={styles.code} selectable testID="invite-code">
            {data.household.inviteCode}
          </Text>
          <Text style={font.small}>Kids sign in with this code, their name and their PIN.</Text>
        </Card>
      ) : null}

      <SectionTitle
        right={
          isParent ? (
            <Button
              small
              variant="secondary"
              label="+ Add child"
              onPress={() => router.push('/member-form')}
            />
          ) : undefined
        }
      >
        Kids
      </SectionTitle>
      {kids.map((k) => (
        <Pressable
          key={k.id}
          accessibilityRole="button"
          accessibilityLabel={`${k.displayName}'s points history`}
          disabled={!isParent && k.id !== member.id}
          onPress={() => router.push({ pathname: '/member/[id]', params: { id: k.id } })}
        >
          <Card>
            <View style={styles.row}>
              <Avatar name={k.displayName} color={k.color} size={44} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[font.body, { fontWeight: '700', fontSize: 16 }]}>
                  {k.displayName}
                  {k.id === member.id ? ' (you)' : ''}
                </Text>
                <View style={styles.pills}>
                  <Pill label={`${points(k.balance)}`} tone="points" />
                  <Pill label={`${k.streak.current}-day streak`} tone="success" />
                  <Pill label={`best ${k.streak.best}`} />
                </View>
              </View>
            </View>
          </Card>
        </Pressable>
      ))}

      <SectionTitle>Parents</SectionTitle>
      <Card style={{ gap: space.sm }}>
        {parents.map((p) => (
          <View key={p.id} style={styles.row}>
            <Avatar name={p.displayName} color={p.color} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={[font.body, { fontWeight: '600' }]}>{p.displayName}</Text>
              {p.email ? <Text style={font.small}>{p.email}</Text> : null}
            </View>
          </View>
        ))}
      </Card>

      <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  code: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 2,
    color: colors.primaryDark,
    backgroundColor: colors.surface,
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
});
