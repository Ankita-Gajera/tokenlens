import { PropsWithChildren } from 'react'
import { StyleSheet, View, ViewProps } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import { Radius } from '@/constants/theme'

/** A section: an optional heading above a floating card. `right` sits opposite the heading. */
export function ScanUiCard({
  title,
  right,
  children,
  style,
  ...props
}: PropsWithChildren<ViewProps & { title?: string; right?: string }>) {
  const { c } = useTheme()
  return (
    <View style={styles.section}>
      {title ? (
        <View style={styles.head}>
          <AppText style={styles.title}>{title}</AppText>
          {right ? <AppText style={[styles.right, { color: c.mut }]}>{right}</AppText> : null}
        </View>
      ) : null}
      <View style={[cardSurface(c), styles.card, style]} {...props}>
        {children}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  head: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
  right: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  card: { borderRadius: Radius.lg, gap: 12, padding: 18 },
})
