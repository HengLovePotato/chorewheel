import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApprovals, useDecideRedemption, useHousehold, useTaskAction } from '@/api/hooks';
import { useSignedInSession } from '@/auth/session';
import { Screen } from '@/components/Screen';
import { TaskCard } from '@/components/TaskCard';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  Pill,
  SectionTitle,
} from '@/components/ui';
import { dayLabel, points } from '@/lib/format';
import { font, space } from '@/theme';

const dueText = (date: string, today: string) => {
  const label = dayLabel(date, today);
  return /^(Today|Yesterday|Tomorrow)$/.test(label) ? label.toLowerCase() : label;
};

export default function ApprovalsScreen() {
  const { member, isParent } = useSignedInSession();
  const approvals = useApprovals(isParent);
  const household = useHousehold();
  const taskAction = useTaskAction();
  const decide = useDecideRedemption();
  const [busy, setBusy] = useState<string | null>(null);
  const today = household.data?.household.today ?? '';
  const balances = new Map(household.data?.members.map((m) => [m.id, m.balance]));

  const tasks = approvals.data?.tasks ?? [];
  const requests = approvals.data?.redemptions ?? [];

  return (
    <Screen
      title="Approvals"
      subtitle="Check finished chores and reward requests."
      refreshing={approvals.isRefetching}
      onRefresh={() => void approvals.refetch()}
    >
      <ErrorBanner error={approvals.error ?? taskAction.error ?? decide.error} />
      {approvals.isPending ? <Loading /> : null}
      {!approvals.isPending && tasks.length === 0 && requests.length === 0 ? (
        <EmptyState title="All caught up" body="Nothing is waiting for you right now." />
      ) : null}

      {tasks.length > 0 ? <SectionTitle>Chores to check</SectionTitle> : null}
      {tasks.map((t) => (
        <View key={t.id} style={{ gap: 4 }}>
          <Text style={font.small}>Due {dueText(t.dueOn, today)}</Text>
          <TaskCard
            task={t}
            today={today}
            viewerId={member.id}
            isParent
            showAssignee
            busy={busy === t.id && taskAction.isPending}
            onAction={(action, note) => {
              setBusy(t.id);
              taskAction.mutate({ id: t.id, action, note }, { onSettled: () => setBusy(null) });
            }}
          />
        </View>
      ))}

      {requests.length > 0 ? <SectionTitle>Reward requests</SectionTitle> : null}
      {requests.map((r) => (
        <Card key={r.id}>
          <View style={styles.row}>
            <Avatar name={r.member.displayName} color={r.member.color} size={36} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[font.body, { fontWeight: '700' }]}>{r.reward.title}</Text>
              <Text style={font.small}>
                {r.member.displayName} has {points(balances.get(r.member.id) ?? 0)}
              </Text>
            </View>
            <Pill label={`−${points(r.cost)}`} tone="points" />
          </View>
          <View style={styles.row}>
            <Button
              small
              label="Approve"
              variant="success"
              style={{ flex: 1 }}
              loading={busy === r.id && decide.isPending}
              onPress={() => {
                setBusy(r.id);
                decide.mutate({ id: r.id, action: 'approve' }, { onSettled: () => setBusy(null) });
              }}
              accessibilityLabel={`Approve ${r.reward.title} for ${r.member.displayName}`}
            />
            <Button
              small
              label="Not now"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={busy === r.id}
              onPress={() => {
                setBusy(r.id);
                decide.mutate({ id: r.id, action: 'decline' }, { onSettled: () => setBusy(null) });
              }}
            />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
