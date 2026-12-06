import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  useDecideRedemption,
  useDeleteReward,
  useHousehold,
  useRedeem,
  useRedemptions,
  useRewards,
} from '@/api/hooks';
import type { RedemptionStatus } from '@/api/types';
import { useSignedInSession } from '@/auth/session';
import { Screen } from '@/components/Screen';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Loading,
  Pill,
  ProgressBar,
  SectionTitle,
} from '@/components/ui';
import { points } from '@/lib/format';
import { colors, font, space } from '@/theme';

const statusTone: Record<RedemptionStatus, 'info' | 'success' | 'danger' | 'neutral'> = {
  requested: 'info',
  approved: 'success',
  declined: 'danger',
  cancelled: 'neutral',
};
const statusText: Record<RedemptionStatus, string> = {
  requested: 'Waiting',
  approved: 'Approved',
  declined: 'Not this time',
  cancelled: 'Cancelled',
};

export default function RewardsScreen() {
  const { member, isParent } = useSignedInSession();
  const rewards = useRewards();
  const redemptions = useRedemptions();
  const household = useHousehold();
  const redeem = useRedeem();
  const decide = useDecideRedemption();
  const remove = useDeleteReward();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const me = household.data?.members.find((m) => m.id === member.id);
  const available = me?.available ?? 0;

  return (
    <Screen
      title="Rewards"
      subtitle={
        isParent ? 'What points can be spent on.' : `You have ${points(available)} to spend.`
      }
      refreshing={rewards.isRefetching}
      onRefresh={() => {
        void rewards.refetch();
        void redemptions.refetch();
        void household.refetch();
      }}
      headerRight={
        isParent ? (
          <Button
            small
            label="+ New"
            onPress={() => router.push('/reward-form')}
            accessibilityLabel="New reward"
          />
        ) : undefined
      }
    >
      <ErrorBanner error={rewards.error ?? redeem.error ?? decide.error ?? remove.error} />
      {rewards.isPending ? <Loading /> : null}
      {rewards.data?.length === 0 ? (
        <EmptyState
          title="No rewards yet"
          body={isParent ? 'Add a few treats worth saving for.' : 'Ask a parent to add some!'}
        />
      ) : null}

      {rewards.data?.map((r) => {
        const affordable = available >= r.cost;
        return (
          <Card key={r.id}>
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[font.body, { fontWeight: '700', fontSize: 16 }]}>{r.title}</Text>
                {r.description ? <Text style={font.small}>{r.description}</Text> : null}
              </View>
              <Pill label={points(r.cost)} tone="points" />
            </View>
            {!isParent ? (
              affordable ? (
                <Button
                  small
                  label="Ask for this"
                  loading={redeem.isPending && redeem.variables === r.id}
                  onPress={() => redeem.mutate(r.id)}
                  accessibilityLabel={`Ask for ${r.title}`}
                />
              ) : (
                <View style={{ gap: 4 }}>
                  <ProgressBar value={available / r.cost} color={colors.points} />
                  <Text style={font.small}>{r.cost - available} more points to go</Text>
                </View>
              )
            ) : (
              <Button
                small
                variant={confirmDelete === r.id ? 'danger' : 'ghost'}
                label={confirmDelete === r.id ? 'Tap again to remove' : 'Remove'}
                onPress={() => {
                  if (confirmDelete === r.id) {
                    remove.mutate(r.id);
                    setConfirmDelete(null);
                  } else setConfirmDelete(r.id);
                }}
              />
            )}
          </Card>
        );
      })}

      {(redemptions.data?.length ?? 0) > 0 ? (
        <SectionTitle>{isParent ? 'Recent requests' : 'My requests'}</SectionTitle>
      ) : null}
      {redemptions.data?.slice(0, 15).map((r) => (
        <Card key={r.id} style={{ paddingVertical: space.md }}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[font.body, { fontWeight: '600' }]}>{r.reward.title}</Text>
              <Text style={font.small}>
                {isParent ? `${r.member.displayName} · ` : ''}
                {points(r.cost)}
              </Text>
            </View>
            <Pill label={statusText[r.status]} tone={statusTone[r.status]} />
          </View>
          {!isParent && r.status === 'requested' ? (
            <Button
              small
              variant="ghost"
              label="Cancel request"
              onPress={() => decide.mutate({ id: r.id, action: 'cancel' })}
            />
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
