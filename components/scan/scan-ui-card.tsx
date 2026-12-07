import { PropsWithChildren } from 'react'
import { StyleSheet, View, ViewProps } from 'react-native'
import { AppText } from '@/components/app-text'
import { useThemeColor } from '@/hooks/use-theme-color'

export function ScanUiCard({ title, children, style, ...props }: PropsWithChildren<ViewProps & { title?: string }>) {
  const borderColor = useThemeColor({}, 'border')
  const backgroundColor = useThemeColor({ light: '#f7f8fa', dark: '#1c1e20' }, 'background')
  return (
    <View style={[styles.card, { borderColor, backgroundColor }, style]} {...props}>
      {title ? <AppText style={styles.title}>{title}</AppText> : null}
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: 10, padding: 16 },
  title: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, opacity: 0.6, textTransform: 'uppercase' },
})
