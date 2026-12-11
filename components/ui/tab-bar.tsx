import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { Tabs, useSegments } from 'expo-router'
import type { ComponentProps } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

const TABS: Record<string, { label: string; icon: keyof typeof MaterialIcons.glyphMap }> = {
  scan: { label: 'Scan', icon: 'qr-code-scanner' },
  xray: { label: 'X-ray', icon: 'layers' },
  account: { label: 'Wallet', icon: 'account-balance-wallet' },
  settings: { label: 'Settings', icon: 'settings' },
}

/**
 * A floating bar with all four destinations labelled. It steps aside on inner screens (a report,
 * the camera, send and receive) so their own actions can sit at the bottom.
 */
export function TabBar({ state, navigateToTab }: TabBarProps) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  // ['(tabs)', 'scan'] is a tab's home; anything deeper is an inner screen.
  const segments = useSegments() as string[]
  if (segments.length > 2) return null

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) + 8 }]}>
      <View
        style={[
          styles.bar,
          { backgroundColor: c.card, borderColor: c.line, borderWidth: c.cardBorderWidth, boxShadow: c.shadowRaised },
        ]}
      >
        {state.routes.map((route, index) => {
          const tab = TABS[route.name]
          if (!tab) return null
          const selected = state.index === index
          const color = selected ? c.primaryInk : c.mut
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected }}
              onPress={() => navigateToTab(route.key)}
              style={({ pressed }) => [styles.item, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}
            >
              <View style={[styles.icon, selected ? { backgroundColor: c.primarySoft } : null]}>
                <MaterialIcons name={tab.icon} size={22} color={color} />
              </View>
              <AppText style={[styles.label, { color }]}>{tab.label}</AppText>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', left: 20, position: 'absolute', right: 20 },
  bar: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 26,
    flexDirection: 'row',
    height: 70,
    maxWidth: 520,
    paddingHorizontal: 8,
    width: '100%',
  },
  item: { alignItems: 'center', flex: 1, gap: 3, justifyContent: 'center', minHeight: 56 },
  icon: { alignItems: 'center', borderRadius: 15, height: 30, justifyContent: 'center', width: 52 },
  label: { fontSize: 11, fontWeight: '700', lineHeight: 14 },
})
