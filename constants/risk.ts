import type { ThemeColors } from '@/constants/theme'
import type { CheckLevel, VerdictLevel } from '@/lib/api'

const LEVEL = { low: 'ok', medium: 'warn', high: 'danger', unknown: 'unknown' } as const

export interface RiskTone {
  /** Strong colour for bars, dots and gauge arcs. */
  solid: string
  /** Soft background for chips and icon badges. */
  bg: string
  /** Text colour that stays readable on `bg` and on the card. */
  fg: string
}

export function checkTone(c: ThemeColors, level: CheckLevel): RiskTone {
  if (level === 'ok') return { solid: c.ok, bg: c.okBg, fg: c.okFg }
  if (level === 'warn') return { solid: c.warn, bg: c.warnBg, fg: c.warnFg }
  if (level === 'danger') return { solid: c.bad, bg: c.badBg, fg: c.badFg }
  return { solid: c.unknown, bg: c.fill, fg: c.mut }
}

export const verdictTone = (c: ThemeColors, level: VerdictLevel) => checkTone(c, LEVEL[level])

export const checkIcon = { ok: 'check', warn: 'priority-high', danger: 'close', unknown: 'question-mark' } as const
