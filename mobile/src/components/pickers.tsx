import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MemberRef, Weekday } from '@/api/types';
import { WEEKDAYS, weekdayShort } from '@/lib/format';
import { colors, font, radius, space } from '@/theme';
import { Avatar } from './ui';

export function WeekdayPicker({
  value,
  onChange,
  error,
}: {
  value: Weekday[];
  onChange: (days: Weekday[]) => void;
  error?: string;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={font.label}>On these days</Text>
      <View style={styles.wrap}>
        {WEEKDAYS.map((day) => {
          const selected = value.includes(day);
          return (
            <Pressable
              key={day}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={weekdayShort(day)}
              onPress={() =>
                onChange(
                  selected
                    ? value.filter((d) => d !== day)
                    : WEEKDAYS.filter((d) => d === day || value.includes(d)),
                )
              }
              style={[styles.day, selected && styles.daySelected]}
            >
              <Text style={[styles.dayText, selected && { color: colors.onPrimary }]}>
                {weekdayShort(day).slice(0, 2)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

/**
 * Pick who shares a chore. Tap order is rotation order: the first person
 * gets the first occurrence, the second the next, and so on.
 */
export function RotationPicker({
  members,
  value,
  onChange,
  error,
}: {
  members: MemberRef[];
  value: string[];
  onChange: (ids: string[]) => void;
  error?: string;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={font.label}>Who takes turns (tap in rotation order)</Text>
      <View style={{ gap: space.sm }}>
        {members.map((m) => {
          const position = value.indexOf(m.id);
          const selected = position >= 0;
          return (
            <Pressable
              key={m.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${m.displayName}${selected ? `, turn ${position + 1}` : ''}`}
              onPress={() =>
                onChange(selected ? value.filter((id) => id !== m.id) : [...value, m.id])
              }
              style={[styles.member, selected && styles.memberSelected]}
            >
              <Avatar name={m.displayName} color={m.color} size={32} />
              <Text style={[font.body, { flex: 1, fontWeight: '600' }]}>{m.displayName}</Text>
              <View style={[styles.order, selected && styles.orderSelected]}>
                <Text style={{ color: selected ? colors.onPrimary : colors.textMuted }}>
                  {selected ? position + 1 : '+'}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

export function ColorPicker({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={font.label}>Colour</Text>
      <View style={styles.wrap}>
        {options.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ selected: c === value }}
            accessibilityLabel={`Colour ${c}`}
            onPress={() => onChange(c)}
            style={[
              styles.swatch,
              { backgroundColor: c },
              c === value && { borderColor: colors.text, borderWidth: 3 },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  day: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayText: { fontWeight: '700', color: colors.text },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  memberSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  order: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  orderSelected: { backgroundColor: colors.primary },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
});
