import { router } from 'expo-router';
import { useState } from 'react';
import { ApiError } from '@/api/client';
import { useSaveReward } from '@/api/hooks';
import { Screen } from '@/components/Screen';
import { Button, Card, ErrorBanner, TextField } from '@/components/ui';

export default function RewardFormScreen() {
  const save = useSaveReward();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cost, setCost] = useState('50');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async () => {
    const next: Record<string, string> = {};
    const n = Number(cost);
    if (!title.trim()) next.title = 'Name the reward';
    if (!Number.isInteger(n) || n < 1) next.cost = 'Use a whole number of points';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await save.mutateAsync({ title: title.trim(), description: description.trim(), cost: n });
      router.back();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Card>
        <TextField
          label="Reward"
          value={title}
          onChangeText={setTitle}
          placeholder="Pick the Friday movie"
          maxLength={80}
          error={errors.title}
        />
        <TextField
          label="Details (optional)"
          value={description}
          onChangeText={setDescription}
          placeholder="Any rules or limits"
          maxLength={500}
        />
        <TextField
          label="Cost in points"
          value={cost}
          onChangeText={(v) => setCost(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          error={errors.cost}
        />
      </Card>
      <ErrorBanner error={save.error} />
      <Button label="Add reward" onPress={submit} loading={save.isPending} />
    </Screen>
  );
}
