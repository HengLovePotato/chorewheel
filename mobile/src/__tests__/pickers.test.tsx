import { render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import type { Weekday } from '@/api/types';
import { RotationPicker, WeekdayPicker } from '@/components/pickers';

function RotationHarness({ onChange }: { onChange: (ids: string[]) => void }) {
  const [value, setValue] = useState<string[]>([]);
  return (
    <RotationPicker
      members={[
        { id: 'a', displayName: 'Ava', color: '#F97316' },
        { id: 'b', displayName: 'Ben', color: '#22C55E' },
        { id: 'c', displayName: 'Cy', color: '#0EA5E9' },
      ]}
      value={value}
      onChange={(ids) => {
        setValue(ids);
        onChange(ids);
      }}
    />
  );
}

describe('RotationPicker', () => {
  it('records tap order as rotation order and lets you remove people', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<RotationHarness onChange={onChange} />);
    await user.press(screen.getByRole('checkbox', { name: 'Cy' }));
    await user.press(screen.getByRole('checkbox', { name: 'Ava' }));
    expect(onChange).toHaveBeenLastCalledWith(['c', 'a']);
    expect(screen.getByRole('checkbox', { name: 'Ava, turn 2' })).toBeChecked();
    await user.press(screen.getByRole('checkbox', { name: 'Cy, turn 1' }));
    expect(onChange).toHaveBeenLastCalledWith(['a']);
  });
});

describe('WeekdayPicker', () => {
  it('keeps days in calendar order', async () => {
    const user = userEvent.setup();
    let days: Weekday[] = ['fri'];
    const onChange = jest.fn((next: Weekday[]) => (days = next));
    await render(<WeekdayPicker value={days} onChange={onChange} />);
    await user.press(screen.getByRole('checkbox', { name: 'Tue' }));
    expect(onChange).toHaveBeenLastCalledWith(['tue', 'fri']);
  });
});
