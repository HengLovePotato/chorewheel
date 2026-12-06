import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useHousehold, useTaskAction, useTasks } from '@/api/hooks';
import type { MemberSummary, Task } from '@/api/types';
import { useSignedInSession } from '@/auth/session';
import { Screen } from '@/components/Screen';
import { TaskCard } from '@/components/TaskCard';
import {
  Avatar,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  Pill,
  ProgressBar,
  SectionTitle,
} from '@/components/ui';
import { addDays, dayLabel, formatDate, greeting, points } from '@/lib/format';
import { colors, font, space } from '@/theme';

export default function TodayScreen() {
  const { member, isParent } = useSignedInSession();
  const household = useHousehold();
  const today = household.data?.household.today;
  const tasks = useTasks(today && addDays(today, -6), today && addDays(today, 3));
  const action = useTaskAction();
  const [busyId, setBusyId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const list = tasks.data?.tasks ?? [];
    return {
      // Earlier days stay visible until they're finished, including while waiting for review.
      overdue: list.filter(
        (t) =>
          today &&
          t.dueOn < today &&
          (t.status === 'todo' || t.status === 'rejected' || t.status === 'submitted'),
      ),
      today: list.filter((t) => t.dueOn === today),
      upcoming: list.filter((t) => today && t.dueOn > today),
    };
  }, [tasks.data, today]);

  const me = household.data?.members.find((m) => m.id === member.id);
  const kids = household.data?.members.filter((m) => m.role === 'child') ?? [];

  const act =
    (task: Task) => (kind: Parameters<typeof action.mutate>[0]['action'], note?: string) => {
      setBusyId(task.id);
      action.mutate({ id: task.id, action: kind, note }, { onSettled: () => setBusyId(null) });
    };

  const renderTask = (t: Task) => (
    <TaskCard
      key={t.id}
      task={t}
      today={today ?? ''}
      viewerId={member.id}
      isParent={isParent}
      showAssignee={isParent}
      busy={busyId === t.id && action.isPending}
      onAction={act(t)}
    />
  );

  const loading = household.isPending || tasks.isPending;

  return (
    <Screen
      title={`${greeting(new Date().getHours())}, ${member.displayName}`}
      subtitle={today ? formatDate(today) : undefined}
      refreshing={household.isRefetching || tasks.isRefetching}
      onRefresh={() => {
        void household.refetch();
        void tasks.refetch();
      }}
    >
      <ErrorBanner error={household.error ?? tasks.error ?? action.error} />
      {loading ? <Loading /> : null}

      {!isParent && me ? <KidStats me={me} /> : null}
      {isParent && kids.length > 0 ? <FamilyProgress kids={kids} /> : null}

      {groups.overdue.length > 0 ? (
        <>
          <SectionTitle
            right={
              <Pill
                label={`${groups.overdue.filter((t) => t.overdue).length} late`}
                tone="warning"
              />
            }
          >
            Catch up
          </SectionTitle>
          {groups.overdue.map(renderTask)}
        </>
      ) : null}

      {!loading ? (
        <>
          <SectionTitle>Today</SectionTitle>
          {groups.today.length === 0 ? (
            <EmptyState
              title="Nothing due today"
              body={isParent ? 'Add a chore to get the wheel turning.' : 'Enjoy the day off!'}
            />
          ) : (
            groups.today.map(renderTask)
          )}
        </>
      ) : null}

      {groups.upcoming.length > 0 ? (
        <>
          <SectionTitle>Coming up</SectionTitle>
          <Card style={{ gap: space.sm }}>
            {groups.upcoming.map((t) => (
              <View key={t.id} style={styles.upcoming}>
                <Text style={[font.small, { width: 76 }]}>{dayLabel(t.dueOn, today ?? '')}</Text>
                <Text style={[font.body, { flex: 1 }]} numberOfLines={1}>
                  {t.title}
                </Text>
                {isParent ? (
                  <Avatar name={t.assignee.displayName} color={t.assignee.color} size={24} />
                ) : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function KidStats({ me }: { me: MemberSummary }) {
  return (
    <View style={styles.stats}>
      <Card
        style={[
          styles.stat,
          { backgroundColor: colors.pointsSoft, borderColor: colors.pointsSoft },
        ]}
      >
        <Text style={styles.statValue} testID="points-balance">
          {me.available}
        </Text>
        <Text style={font.label}>points to spend</Text>
      </Card>
      <Card
        style={[
          styles.stat,
          { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
        ]}
      >
        <Text style={styles.statValue}>{me.streak.current}🔥</Text>
        <Text style={font.label}>day streak · best {me.streak.best}</Text>
      </Card>
    </View>
  );
}

function FamilyProgress({ kids }: { kids: MemberSummary[] }) {
  return (
    <Card>
      <Text style={font.heading}>Today’s progress</Text>
      {kids.map((k) => (
        <View key={k.id} style={styles.progressRow}>
          <Avatar name={k.displayName} color={k.color} size={32} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={styles.progressLabel}>
              <Text style={[font.body, { fontWeight: '600' }]}>{k.displayName}</Text>
              <Text style={font.small}>
                {k.today.total === 0 ? 'Free day' : `${k.today.done}/${k.today.total} done`} ·{' '}
                {points(k.available)}
              </Text>
            </View>
            <ProgressBar
              value={k.today.total === 0 ? 1 : k.today.done / k.today.total}
              color={k.color}
            />
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, gap: 2 },
  statValue: { fontSize: 30, fontWeight: '800', color: colors.text },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  progressLabel: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  upcoming: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
