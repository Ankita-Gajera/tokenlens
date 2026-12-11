/**
 * TokenLens design tokens. Violet is the one brand colour; green, amber and red are reserved
 * for risk status. Each theme defines the same keys, so components never branch on the mode.
 */
export interface ThemeColors {
  bg: string
  card: string
  ink: string
  mut: string
  primary: string
  primaryInk: string
  primarySoft: string
  onPrimary: string
  fill: string
  line: string
  seg: string
  ok: string
  okBg: string
  okFg: string
  warn: string
  warnBg: string
  warnFg: string
  bad: string
  badBg: string
  badFg: string
  unknown: string
  scrim: string
  cardBorderWidth: number
  shadowCard: string
  shadowRaised: string
  shadowPrimary: string
}

export const lightColors: ThemeColors = {
  bg: '#F7F6FC',
  card: '#FFFFFF',
  ink: '#191635',
  mut: '#6B6885',
  primary: '#6C47FF',
  primaryInk: '#4B2BD6',
  primarySoft: '#F0ECFF',
  onPrimary: '#FFFFFF',
  fill: '#EEECF6',
  line: '#E8E5F4',
  seg: '#FFFFFF',
  ok: '#12B886',
  okBg: '#E6F7F0',
  okFg: '#0B7A55',
  warn: '#F2A91E',
  warnBg: '#FFF4DC',
  warnFg: '#8A5200',
  bad: '#E0453A',
  badBg: '#FDECEA',
  badFg: '#B3261E',
  unknown: '#8D8AA5',
  scrim: 'rgba(25,22,53,0.38)',
  cardBorderWidth: 0,
  shadowCard: '0 2px 6px rgba(40,26,110,0.05), 0 14px 34px rgba(40,26,110,0.08)',
  shadowRaised: '0 4px 10px rgba(40,26,110,0.06), 0 18px 40px rgba(40,26,110,0.16)',
  shadowPrimary: '0 8px 20px rgba(108,71,255,0.26)',
}

export const darkColors: ThemeColors = {
  bg: '#0E0C18',
  card: '#1A1729',
  ink: '#F3F1FF',
  mut: '#B1AECB',
  primary: '#6C47FF',
  primaryInk: '#BBAAFF',
  primarySoft: '#2A2352',
  onPrimary: '#FFFFFF',
  fill: '#2B2743',
  line: '#2F2A47',
  seg: '#35305A',
  ok: '#12B886',
  okBg: 'rgba(18,184,134,0.16)',
  okFg: '#5FE0B4',
  warn: '#F2A91E',
  warnBg: 'rgba(242,169,30,0.16)',
  warnFg: '#F5C25B',
  bad: '#E0453A',
  badBg: 'rgba(224,69,58,0.18)',
  badFg: '#FF9288',
  unknown: '#8D8AA5',
  scrim: 'rgba(0,0,0,0.6)',
  // Shadows do not read on a dark canvas, so cards get a hairline edge instead.
  cardBorderWidth: 1,
  shadowCard: '0 14px 34px rgba(0,0,0,0.45)',
  shadowRaised: '0 18px 40px rgba(0,0,0,0.6)',
  shadowPrimary: '0 8px 20px rgba(108,71,255,0.30)',
}

export const Radius = { sm: 12, md: 18, lg: 24, xl: 28, pill: 999 } as const

/** Plus Jakarta Sans, one file per weight (Android needs the family name, not `fontWeight`). */
export const Font = {
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  700: 'PlusJakartaSans_700Bold',
  800: 'PlusJakartaSans_800ExtraBold',
} as const

export function fontFor(weight: string | number | undefined): string {
  const n = weight === 'bold' ? 700 : Number(weight ?? 500)
  if (n >= 800) return Font[800]
  if (n >= 700) return Font[700]
  if (n >= 600) return Font[600]
  return Font[500]
}

/** The floating tab bar covers the bottom of every top-level screen; scroll content clears it. */
export const TAB_BAR_SPACE = 112
