import { PropsWithChildren, ReactNode } from 'react'
import { ScrollView, type ScrollViewProps, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'
import { TAB_BAR_SPACE } from '@/constants/theme'

/**
 * A top-level tab screen: canvas colour, a small label over a bold title, an optional control
 * on the right, and scrolling content that clears the floating tab bar.
 */
export function Screen({
  label,
  title,
  right,
  children,
  ...scroll
}: PropsWithChildren<{ label: string; title: string; right?: ReactNode } & ScrollViewProps>) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={{ backgroundColor: c.bg, flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        {...scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: TAB_BAR_SPACE + insets.bottom, paddingTop: insets.top + 16 },
        ]}
      >
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <AppText style={[styles.label, { color: c.mut }]}>{label}</AppText>
            <AppText style={styles.title} numberOfLines={1}>
              {title}
            </AppText>
          </View>
          {right}
        </View>
        {children}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  content: { alignSelf: 'center', gap: 24, maxWidth: 600, paddingHorizontal: 20, width: '100%' },
  head: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  label: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, lineHeight: 30, marginTop: 2 },
})
