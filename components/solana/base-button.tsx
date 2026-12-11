import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import React from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'

/** The small rounded wallet button used in headers and in "connect to continue" prompts. */
export function BaseButton({ disabled, label, onPress }: { disabled?: boolean; label: string; onPress?: () => void }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        cardSurface(c),
        styles.trigger,
        { opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}
    >
      <MaterialIcons name="account-balance-wallet" color={c.primaryInk} size={18} />
      <AppText style={[styles.label, { color: c.primaryInk }]}>{label}</AppText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  trigger: { alignItems: 'center', borderRadius: 20, flexDirection: 'row', gap: 7, height: 40, paddingHorizontal: 14 },
  label: { fontSize: 13.5, fontWeight: '700', lineHeight: 18 },
})
