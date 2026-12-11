import { PropsWithChildren, useEffect, useState } from 'react'
import { Animated, Easing, type ViewStyle } from 'react-native'
import { useTheme } from '@/components/theme/theme-provider'

/** Fades and slides its children up once. Skipped when the phone asks for reduced motion. */
export function Rise({ delay = 0, style, children }: PropsWithChildren<{ delay?: number; style?: ViewStyle }>) {
  const { reduceMotion } = useTheme()
  const [value] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (reduceMotion) {
      value.setValue(1)
      return
    }
    const animation = Animated.timing(value, {
      toValue: 1,
      delay,
      duration: 480,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [delay, reduceMotion, value])
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: value,
          transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** A soft grey block that pulses while content loads. */
export function Skeleton({ style }: { style?: ViewStyle }) {
  const { c, reduceMotion } = useTheme()
  const [value] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (reduceMotion) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 0.45, duration: 650, useNativeDriver: true }),
        Animated.timing(value, { toValue: 1, duration: 650, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [reduceMotion, value])
  return <Animated.View style={[{ backgroundColor: c.fill, borderRadius: 12, opacity: value }, style]} />
}
