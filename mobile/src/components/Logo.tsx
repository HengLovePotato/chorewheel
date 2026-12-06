import { View } from 'react-native';
import { colors } from '@/theme';

/** The Chorewheel mark (see docs/assets/logo.svg), drawn with plain views. */
export function Logo({ size = 48 }: { size?: number }) {
  const segment = size / 2;
  // Quadrants in reading order: top-left, top-right, bottom-left, bottom-right.
  const palette = ['#0EA5E9', '#F97316', '#22C55E', '#A855F7'];
  return (
    <View
      accessibilityLabel="Chorewheel logo"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        flexDirection: 'row',
        flexWrap: 'wrap',
        borderWidth: size * 0.06,
        borderColor: colors.primary,
      }}
    >
      {palette.map((c) => (
        <View
          key={c}
          style={{
            width: segment - size * 0.06,
            height: segment - size * 0.06,
            backgroundColor: c,
          }}
        />
      ))}
      <View
        style={{
          position: 'absolute',
          left: size * 0.32,
          top: size * 0.32,
          width: size * 0.24,
          height: size * 0.24,
          borderRadius: size * 0.12,
          backgroundColor: colors.surface,
          borderWidth: size * 0.05,
          borderColor: colors.primary,
        }}
      />
    </View>
  );
}
