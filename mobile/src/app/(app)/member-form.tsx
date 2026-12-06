import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { ApiError } from '@/api/client';
import { useAddMember } from '@/api/hooks';
import { ColorPicker } from '@/components/pickers';
import { Screen } from '@/components/Screen';
import { Button, Card, ErrorBanner, TextField } from '@/components/ui';
import { isValidPin } from '@/lib/validation';
import { font, memberColors } from '@/theme';

export default function MemberFormScreen() {
  const add = useAddMember();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [color, setColor] = useState(memberColors[0] ?? '#F97316');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!name.trim()) next.displayName = 'Enter a name';
    if (!isValidPin(pin)) next.pin = 'PIN must be 4 numbers';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await add.mutateAsync({ displayName: name.trim(), pin, color });
      router.back();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(
          err.code === 'conflict' ? { displayName: 'Someone already has that name' } : err.fields,
        );
      }
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Card>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          maxLength={40}
          error={errors.displayName}
        />
        <TextField
          label="4-digit PIN"
          value={pin}
          onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          maxLength={4}
          error={errors.pin}
          hint="They’ll use this with the family code to sign in."
        />
        <ColorPicker options={memberColors} value={color} onChange={setColor} />
        <Text style={font.small}>The colour marks their chores around the app.</Text>
      </Card>
      <ErrorBanner error={add.isError && !Object.keys(errors).length ? add.error : null} />
      <Button label="Add child" onPress={submit} loading={add.isPending} />
    </Screen>
  );
}
