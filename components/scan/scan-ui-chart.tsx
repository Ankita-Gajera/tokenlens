import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { AppText } from '@/components/app-text'
import { useThemeColor } from '@/hooks/use-theme-color'
import type { PriceChart } from '@/lib/api'
import { formatClock, formatPct, formatPrice } from '@/lib/format'
import { ScanUiCard } from './scan-ui-card'

const HEIGHT = 132
const PAD_Y = 10
// One series, so one neutral series colour; red and green stay reserved for risk status.
const SERIES = '#2f7fd8'

export function ScanUiChart({ chart }: { chart: PriceChart }) {
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  const textColor = useThemeColor({}, 'text')
  const surface = useThemeColor({ light: '#f7f8fa', dark: '#1c1e20' }, 'background')
  const gridColor = useThemeColor({}, 'border')
  const { points, high, low } = chart

  const geometry = useMemo(() => {
    if (width <= 0) return null
    const span = high - low || high || 1
    const x = (index: number) => (index / (points.length - 1)) * width
    const y = (price: number) => PAD_Y + (1 - (price - low) / span) * (HEIGHT - PAD_Y * 2)
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join(' ')
    return { x, y, line, area: `${line} L${width},${HEIGHT} L0,${HEIGHT} Z` }
  }, [points, high, low, width])

  function scrub(locationX: number) {
    if (width <= 0) return
    const index = Math.round((locationX / width) * (points.length - 1))
    setActive(Math.max(0, Math.min(points.length - 1, index)))
  }

  const shown = active === null ? points[points.length - 1] : points[active]
  const hours = Math.round((points[points.length - 1].t - points[0].t) / 3_600_000)

  return (
    <ScanUiCard title={`Price, last ${hours} hours`}>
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
            <Path d={geometry.area} fill={SERIES} fillOpacity={0.1} />
            <Path
              d={geometry.line}
              fill="none"
              stroke={SERIES}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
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

const styles = StyleSheet.create({
  readout: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' },
  price: { fontSize: 22, fontWeight: '800', lineHeight: 28 },
  muted: { fontSize: 12.5, lineHeight: 17, opacity: 0.65 },
})
