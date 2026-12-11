import { Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'

/** A two- or three-way switch: one option is always selected. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
  height = 44,
}: {
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  height?: number
}) {
  const { c } = useTheme()
  return (
    <View accessibilityRole="radiogroup" style={[styles.track, { backgroundColor: c.fill }]}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[
              styles.item,
              { height },
              selected ? { backgroundColor: c.seg, boxShadow: '0 2px 6px rgba(40,26,110,0.12)' } : null,
            ]}
          >
            <AppText style={[styles.label, { color: selected ? c.primaryInk : c.mut }]}>{option.label}</AppText>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: { borderCurve: 'continuous', borderRadius: 18, flexDirection: 'row', padding: 4 },
  item: { alignItems: 'center', borderCurve: 'continuous', borderRadius: 14, flex: 1, justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '700', lineHeight: 20 },
})
