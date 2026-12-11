import { useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { AppText } from '@/components/app-text'
import { useTheme } from '@/components/theme/theme-provider'

const AnimatedPath = Animated.createAnimatedComponent(Path)

/**
 * The TokenLens signature: a half-circle gauge that fills to the safety score while the number
 * counts up. It plays once when it appears.
 */
export function Gauge({ score, color, width = 220 }: { score: number | null; color: string; width?: number }) {
  const { c, reduceMotion } = useTheme()
  const stroke = Math.round(width * 0.073)
  const radius = (width - stroke) / 2 - 2
  const cy = radius + stroke / 2 + 2
  const height = cy + stroke / 2 + 2
  const length = Math.PI * radius
  const d = `M${width / 2 - radius} ${cy} A${radius} ${radius} 0 0 1 ${width / 2 + radius} ${cy}`
  const target = score === null ? 0 : Math.max(0, Math.min(100, score)) / 100

  const [progress] = useState(() => new Animated.Value(0))
  const [counted, setCounted] = useState(0)
  const shown = reduceMotion ? Math.round(target * 100) : counted

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(target)
      return
    }
    progress.setValue(0)
    const id = progress.addListener(({ value }) => setCounted(Math.round(value * 100)))
    const animation = Animated.timing(progress, {
      toValue: target,
      delay: 150,
      duration: 1100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    })
    animation.start()
    return () => {
      animation.stop()
      progress.removeListener(id)
    }
  }, [progress, reduceMotion, target])

  return (
    <View
      accessible
      accessibilityLabel={score === null ? 'No safety score' : `Safety score ${score} out of 100`}
      style={{ alignSelf: 'center', width }}
    >
      <View style={{ height, width }}>
        <Svg width={width} height={height}>
          <Path d={d} stroke={c.fill} strokeWidth={stroke} strokeLinecap="round" fill="none" />
          {score === null ? null : (
            <AnimatedPath
              d={d}
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${length} ${length}`}
              strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [length, 0] })}
              fill="none"
            />
          )}
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <AppText style={[styles.value, { fontSize: width * 0.23, lineHeight: width * 0.25 }]}>
            {score === null ? '?' : shown}
          </AppText>
          <AppText style={[styles.caption, { color: c.mut }]}>SAFETY SCORE</AppText>
        </View>
      </View>
      <View style={styles.ends}>
        <AppText style={[styles.end, { color: c.mut }]}>0</AppText>
        <AppText style={[styles.end, { color: c.mut }]}>100</AppText>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 2 },
  value: { fontWeight: '800', letterSpacing: -1.6 },
  caption: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.4, lineHeight: 16 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, paddingHorizontal: 2 },
  end: { fontSize: 12, fontWeight: '700', lineHeight: 16 },
})
