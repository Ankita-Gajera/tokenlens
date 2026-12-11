import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native'
import { useTheme } from '@/components/theme/theme-provider'
import { fontFor } from '@/constants/theme'

export type AppTextProps = TextProps & {
  type?: 'default' | 'title' | 'defaultSemiBold' | 'subtitle' | 'link'
}

const TYPES = StyleSheet.create({
  default: { fontSize: 15, lineHeight: 22 },
  defaultSemiBold: { fontSize: 15, fontWeight: '700', lineHeight: 22 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6, lineHeight: 34 },
  subtitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3, lineHeight: 26 },
  link: { fontSize: 15, fontWeight: '700', lineHeight: 22 },
})

/**
 * All text goes through here: it applies the theme's ink colour and turns `fontWeight` into the
 * matching Plus Jakarta Sans file, so screens can keep writing ordinary weights.
 */
export function AppText({ style, type = 'default', ...rest }: AppTextProps) {
  const { c } = useTheme()
  const flat = (StyleSheet.flatten([{ color: type === 'link' ? c.primaryInk : c.ink }, TYPES[type], style]) ??
    {}) as TextStyle
  const { fontWeight, ...others } = flat
  return <Text style={[others, { fontFamily: fontFor(fontWeight) }]} {...rest} />
}
