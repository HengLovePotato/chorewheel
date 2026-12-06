import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useHousehold, useLedger, useRemoveMember } from '@/api/hooks';
import { useSignedInSession } from '@/auth/session';
import { Screen } from '@/components/Screen';
import { Avatar, Button, Card, EmptyState, ErrorBanner, Loading } from '@/components/ui';
import { points } from '@/lib/format';
import { colors, font, space } from '@/theme';

export default function MemberHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isParent } = useSignedInSession();
  const household = useHousehold();
  const ledger = useLedger(id);
  const remove = useRemoveMember();
  const [confirm, setConfirm] = useState(false);
  const member = household.data?.members.find((m) => m.id === id);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: member ? `${member.displayName}’s points` : 'Points' }} />
      <ErrorBanner error={ledger.error ?? remove.error} />
      {member ? (
        <Card style={styles.header}>
          <Avatar name={member.displayName} color={member.color} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={styles.balance}>{points(member.balance)}</Text>
            <Text style={font.small}>
              {member.available !== member.balance
                ? `${points(member.balance - member.available)} reserved for requests`
                : `Best streak: ${member.streak.best} days`}
            </Text>
          </View>
        </Card>
      ) : null}
      {ledger.isPending ? <Loading /> : null}
      {ledger.data?.length === 0 ? (
        <EmptyState title="No points yet" body="Finished chores will show up here." />
      ) : null}
      {ledger.data && ledger.data.length > 0 ? (
        <Card style={{ gap: 0, paddingVertical: space.sm }}>
          {ledger.data.map((e, i) => (
            <View key={e.id} style={[styles.entry, i > 0 && styles.divider]}>
              <View style={{ flex: 1 }}>
                <Text style={font.body}>{e.reason}</Text>
                <Text style={font.small}>
                  {new Date(e.createdAt).toLocaleDateString(undefined, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </Text>
              </View>
              <Text style={[styles.delta, { color: e.delta > 0 ? colors.success : colors.points }]}>
                {e.delta > 0 ? '+' : '−'}
                {Math.abs(e.delta)}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
      {isParent && member?.role === 'child' ? (
        <Button
          variant="danger"
          label={
            confirm ? `Tap again to remove ${member.displayName}` : `Remove ${member.displayName}`
          }
          loading={remove.isPending}
          onPress={async () => {
            if (!confirm) return setConfirm(true);
            await remove.mutateAsync(member.id);
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  balance: { fontSize: 28, fontWeight: '800', color: colors.text },
  entry: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  delta: { fontSize: 17, fontWeight: '800' },
});
