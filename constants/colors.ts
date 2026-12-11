import { darkColors, lightColors, type ThemeColors } from '@/constants/theme'

const map = (c: ThemeColors) => ({
  background: c.bg,
  border: c.line,
  icon: c.mut,
  tabIconDefault: c.mut,
  tabIconSelected: c.primaryInk,
  text: c.ink,
  tint: c.primary,
})

export const Colors = { light: map(lightColors), dark: map(darkColors) }
