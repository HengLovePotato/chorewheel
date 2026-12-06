import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useChores } from '@/api/hooks';
import { Screen } from '@/components/Screen';
import { Avatar, Button, Card, EmptyState, ErrorBanner, Loading, Pill } from '@/components/ui';
import { describeSchedule, points } from '@/lib/format';
import { colors, font, space } from '@/theme';

export default function ChoresScreen() {
  const chores = useChores();
  return (
    <Screen
      title="Chores"
      subtitle="Each chore rotates through the people you pick."
      refreshing={chores.isRefetching}
      onRefresh={() => void chores.refetch()}
      headerRight={
        <Button
          small
          label="+ New"
          onPress={() => router.push('/chore-form')}
          accessibilityLabel="New chore"
        />
      }
    >
      <ErrorBanner error={chores.error} />
      {chores.isPending ? <Loading /> : null}
      {chores.data?.length === 0 ? (
        <EmptyState
          title="No chores yet"
          body="Start with something small and daily, like feeding the pet."
        />
      ) : null}
      {chores.data?.map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${c.title}`}
          onPress={() => router.push({ pathname: '/chore-form', params: { id: c.id } })}
        >
          <Card>
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[font.body, { fontWeight: '700', fontSize: 16 }]}>{c.title}</Text>
                <Text style={font.small}>
                  {describeSchedule(c.recurrence, c.weekdays, c.startDate)}
                  {c.requiresApproval ? ' · needs approval' : ''}
                </Text>
              </View>
              <Pill label={points(c.points)} tone="points" />
            </View>
            <View style={styles.rotation}>
              {c.assignees.map((a, i) => (
                <View key={a.id} style={styles.turn}>
                  <Avatar name={a.displayName} color={a.color} size={26} />
                  <Text style={font.small}>{a.displayName}</Text>
                  {i < c.assignees.length - 1 ? (
                    <Text style={{ color: colors.textMuted }}>→</Text>
                  ) : null}
                </View>
              ))}
              {c.assignees.length > 1 ? <Text style={font.small}>↺</Text> : null}
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rotation: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  turn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
