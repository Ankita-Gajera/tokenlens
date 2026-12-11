import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { PropsWithChildren } from 'react'
import { Pressable, PressableProps, StyleSheet } from 'react-native'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'

type AppButtonProps = PropsWithChildren<
  Omit<PressableProps, 'children'> & {
    /** Background of a filled button. Defaults to the brand violet. */
    color?: string
    icon?: keyof typeof MaterialIcons.glyphMap
    variant?: 'filled' | 'outline' | 'tinted' | 'plain'
  }
>

/**
 * filled: the one main action on a screen. outline: a calm secondary action.
 * tinted: a light violet helper action. plain: a text link.
 */
export function AppButton({ children, color, disabled, icon, style, variant = 'tinted', ...props }: AppButtonProps) {
  const { c } = useTheme()
  const filled = variant === 'filled'
  const backgroundColor = filled
    ? (color ?? c.primary)
    : variant === 'tinted'
      ? c.primarySoft
      : variant === 'outline'
        ? c.card
        : 'transparent'
  const textColor = filled ? c.onPrimary : variant === 'outline' ? c.ink : (color ?? c.primaryInk)

  return (
    <Pressable
      {...props}
      disabled={disabled}
      role="button"
      style={(state) => [
        styles.button,
        { backgroundColor, opacity: disabled ? 0.45 : 1, transform: [{ scale: state.pressed ? 0.975 : 1 }] },
        filled && !disabled && !color ? { boxShadow: c.shadowPrimary } : null,
        variant === 'outline' ? { borderColor: c.line, borderWidth: 1.5, boxShadow: c.shadowCard } : null,
        variant === 'plain' ? styles.plain : null,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {icon ? <MaterialIcons name={icon} size={20} color={textColor} /> : null}
      <AppText style={[styles.text, { color: textColor }]}>{children}</AppText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 18,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  plain: { minHeight: 46 },
  text: { fontSize: 16, fontWeight: '700', letterSpacing: -0.1, lineHeight: 22, textAlign: 'center' },
})
