import React from 'react'
import { View, type ViewProps } from 'react-native'
import { useTheme } from '@/components/theme/theme-provider'

export function AppView({ style, ...otherProps }: ViewProps) {
  const { c } = useTheme()
  return <View style={[{ backgroundColor: c.bg, gap: 8 }, style]} {...otherProps} />
}
