import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { ApiError } from '@/api/client';
import { useChore, useDeleteChore, useHousehold, useSaveChore } from '@/api/hooks';
import type { Chore, Recurrence, Weekday } from '@/api/types';
import { RotationPicker, WeekdayPicker } from '@/components/pickers';
import { Screen } from '@/components/Screen';
import { Button, Card, ErrorBanner, Loading, Segmented, TextField } from '@/components/ui';
import { validateChore, type ChoreDraft } from '@/lib/validation';
import { colors, font, space } from '@/theme';

const empty: ChoreDraft = {
  title: '',
  description: '',
  points: '10',
  recurrence: 'daily',
  weekdays: [],
  requiresApproval: true,
  assigneeIds: [],
};

function toDraft(c: Chore): ChoreDraft {
  return {
    title: c.title,
    description: c.description,
    points: String(c.points),
    recurrence: c.recurrence,
    weekdays: c.weekdays,
    requiresApproval: c.requiresApproval,
    assigneeIds: c.assignees.map((a) => a.id),
  };
}

export default function ChoreFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useChore(id);
  if (id && existing.isPending) return <Loading />;
  if (id && existing.error) return <ErrorBanner error={existing.error} />;
  return (
    <ChoreForm
      key={existing.data?.id ?? 'new'}
      id={id}
      initial={existing.data ? toDraft(existing.data) : empty}
    />
  );
}

function ChoreForm({ id, initial }: { id?: string; initial: ChoreDraft }) {
  const household = useHousehold();
  const save = useSaveChore(id);
  const remove = useDeleteChore();
  const [draft, setDraft] = useState<ChoreDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const update = <K extends keyof ChoreDraft>(key: K, value: ChoreDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const submit = async () => {
    const { errors: found, input } = validateChore(draft);
    setErrors(found);
    if (!input) return;
    try {
      await save.mutateAsync(input);
      router.back();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
    }
  };

  const members = household.data?.members ?? [];
  const ordered = [
    ...members.filter((m) => m.role === 'child'),
    ...members.filter((m) => m.role === 'parent'),
  ];

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: id ? 'Edit chore' : 'New chore' }} />
      <Card>
        <TextField
          label="What needs doing?"
          value={draft.title}
          onChangeText={(v) => update('title', v)}
          placeholder="Empty the dishwasher"
          maxLength={80}
          error={errors.title}
        />
        <TextField
          label="Details (optional)"
          value={draft.description}
          onChangeText={(v) => update('description', v)}
          placeholder="Any tips for doing it right"
          multiline
          maxLength={500}
          style={{ minHeight: 72, paddingTop: 12 }}
        />
        <TextField
          label="Points"
          value={draft.points}
          onChangeText={(v) => update('points', v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          error={errors.points}
        />
      </Card>

      <Card>
        <Segmented<Recurrence>
          label="How often"
          options={[
            { value: 'daily', label: 'Daily' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'once', label: 'Once' },
          ]}
          value={draft.recurrence}
          onChange={(v) => update('recurrence', v)}
        />
        {draft.recurrence === 'weekly' ? (
          <WeekdayPicker
            value={draft.weekdays}
            onChange={(v: Weekday[]) => update('weekdays', v)}
            error={errors.weekdays}
          />
        ) : null}
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[font.body, { fontWeight: '600' }]}>A parent checks it</Text>
            <Text style={font.small}>Points are added once a parent approves.</Text>
          </View>
          <Switch
            accessibilityLabel="A parent checks it"
            value={draft.requiresApproval}
            onValueChange={(v) => update('requiresApproval', v)}
            trackColor={{ true: colors.primary, false: colors.border }}
          />
        </View>
      </Card>

      <Card>
        <RotationPicker
          members={ordered}
          value={draft.assigneeIds}
          onChange={(v) => update('assigneeIds', v)}
          error={errors.assigneeIds}
        />
      </Card>

      <ErrorBanner error={save.error ?? remove.error} />
      <Button label={id ? 'Save changes' : 'Add chore'} onPress={submit} loading={save.isPending} />
      {id ? (
        <Button
          label={confirmDelete ? 'Tap again to remove this chore' : 'Remove chore'}
          variant="danger"
          loading={remove.isPending}
          onPress={async () => {
            if (!confirmDelete) return setConfirmDelete(true);
            await remove.mutateAsync(id);
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
