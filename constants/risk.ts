import type { CheckLevel, VerdictLevel } from '@/lib/api'

export const RiskColors = {
  ok: '#1f9d55',
  warn: '#d9822b',
  danger: '#d64545',
  unknown: '#7b8794',
} as const

export const checkColor = (level: CheckLevel) => RiskColors[level]

export const verdictColor = (level: VerdictLevel) =>
  level === 'low'
    ? RiskColors.ok
    : level === 'medium'
      ? RiskColors.warn
      : level === 'high'
        ? RiskColors.danger
        : RiskColors.unknown

export const checkIcon = { ok: 'check-circle', warn: 'error', danger: 'cancel', unknown: 'help' } as const
