import { useEffect, useMemo, useState } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'
import { AppText } from '@/components/app-text'
import { useStyles, useTheme } from '@/components/theme/theme-provider'
import type { ThemeColors } from '@/constants/theme'
import type { PriceChart } from '@/lib/api'
import { formatClock, formatPct, formatPrice } from '@/lib/format'
import { ScanUiCard } from './scan-ui-card'

const HEIGHT = 132
const PAD_Y = 10
const AnimatedPath = Animated.createAnimatedComponent(Path)

export function ScanUiChart({ chart }: { chart: PriceChart }) {
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  const { c, reduceMotion } = useTheme()
  const styles = useStyles(makeStyles)
  // One series, so one neutral series colour; red and green stay reserved for risk status.
  const SERIES = c.primary
  const textColor = c.ink
  const surface = c.card
  const gridColor = c.line
  const [draw] = useState(() => new Animated.Value(reduceMotion ? 0 : 1))
  useEffect(() => {
    if (reduceMotion) return
    const animation = Animated.timing(draw, {
      toValue: 0,
      delay: 250,
      duration: 1300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    })
    animation.start()
    return () => animation.stop()
  }, [draw, reduceMotion])
  const { points, high, low } = chart

  const geometry = useMemo(() => {
    if (width <= 0) return null
    const span = high - low || high || 1
    const x = (index: number) => (index / (points.length - 1)) * width
    const y = (price: number) => PAD_Y + (1 - (price - low) / span) * (HEIGHT - PAD_Y * 2)
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join(' ')
    // The line's length, so it can draw itself from left to right once.
    let length = 0
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(x(i) - x(i - 1), y(points[i].price) - y(points[i - 1].price))
    }
    return { x, y, line, length: Math.ceil(length) + 4, area: `${line} L${width},${HEIGHT} L0,${HEIGHT} Z` }
  }, [points, high, low, width])

  function scrub(locationX: number) {
    if (width <= 0) return
    const index = Math.round((locationX / width) * (points.length - 1))
    setActive(Math.max(0, Math.min(points.length - 1, index)))
  }

  const shown = active === null ? points[points.length - 1] : points[active]
  const hours = Math.round((points[points.length - 1].t - points[0].t) / 3_600_000)

  return (
    <ScanUiCard title="Price" right={`Last ${hours} hours`}>
      <View style={styles.readout}>
        <AppText style={styles.price}>{formatPrice(shown.price)}</AppText>
        <AppText style={styles.muted}>
          {active === null ? `${formatPct(chart.changePct)} over ${hours}h` : formatClock(shown.t)}
        </AppText>
      </View>
      <View
        accessible
        accessibilityLabel={`Price chart. Now ${formatPrice(points[points.length - 1].price)}, ${formatPct(chart.changePct)} over ${hours} hours. High ${formatPrice(high)}, low ${formatPrice(low)}.`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => scrub(event.nativeEvent.locationX)}
        onResponderMove={(event) => scrub(event.nativeEvent.locationX)}
        onResponderRelease={() => setActive(null)}
        onResponderTerminate={() => setActive(null)}
        style={{ height: HEIGHT }}
      >
        {geometry ? (
          <Svg width={width} height={HEIGHT}>
            <Line x1={0} x2={width} y1={PAD_Y} y2={PAD_Y} stroke={gridColor} strokeWidth={1} />
            <Line x1={0} x2={width} y1={HEIGHT - PAD_Y} y2={HEIGHT - PAD_Y} stroke={gridColor} strokeWidth={1} />
            <Defs>
              <LinearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={SERIES} stopOpacity={0.2} />
                <Stop offset="1" stopColor={SERIES} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={geometry.area} fill="url(#priceFill)" />
            <AnimatedPath
              d={geometry.line}
              fill="none"
              stroke={SERIES}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={`${geometry.length} ${geometry.length}`}
              strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [0, geometry.length] })}
            />
            {active !== null ? (
              <>
                <Line
                  x1={geometry.x(active)}
                  x2={geometry.x(active)}
                  y1={0}
                  y2={HEIGHT}
                  stroke={textColor}
                  strokeOpacity={0.45}
                  strokeWidth={1}
                />
                <Circle
                  cx={geometry.x(active)}
                  cy={geometry.y(points[active].price)}
                  r={5}
                  fill={SERIES}
                  stroke={surface}
                  strokeWidth={2}
                />
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View style={styles.readout}>
        <AppText style={styles.muted}>Low {formatPrice(low)}</AppText>
        <AppText style={styles.muted}>High {formatPrice(high)}</AppText>
      </View>
      <AppText style={[styles.muted, { textAlign: 'center' }]}>Touch and drag the chart to read a price.</AppText>
    </ScanUiCard>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    readout: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
    price: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, lineHeight: 28 },
    muted: { color: c.mut, fontSize: 13, lineHeight: 18 },
  })
