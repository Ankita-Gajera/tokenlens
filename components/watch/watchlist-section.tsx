import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import { Rise } from '@/components/ui/rise'
import { TokenLogo } from '@/components/ui/token-logo'
import { verdictTone } from '@/constants/risk'
import { MAX_WATCHED, type WatchedToken, type WatchLevel } from '@/lib/watchlist'
import { ellipsify } from '@/utils/ellipsify'
import { useRemoveWatch, useWatchlist } from './use-watchlist'

const LEVEL_TEXT: Record<WatchLevel, string> = {
  low: 'No major red flags',
  medium: 'Be careful',
  high: 'High risk',
  unknown: 'Unknown',
}

/** "4 min", "3 h", "2 d": short enough to sit next to the verdict on one line. */
function shortGap(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} d`
}

function Row({ item, now, onOpen }: { item: WatchedToken; now: number; onOpen: (address: string) => void }) {
  const { c } = useTheme()
  const remove = useRemoveWatch()
  const tone = verdictTone(c, item.level)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open the report for ${item.name ?? item.symbol ?? 'this token'}`}
      onPress={() => onOpen(item.address)}
      style={({ pressed }) => [styles.row, pressed ? { backgroundColor: c.primarySoft } : null]}
    >
      <View>
        <TokenLogo uri={item.imageUrl} symbol={item.symbol} size={42} />
        {item.alert ? <View style={[styles.dot, { backgroundColor: c.bad, borderColor: c.card }]} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText style={styles.title} numberOfLines={1}>
          {item.name ?? item.symbol ?? ellipsify(item.address, 6)}
        </AppText>
        {item.alert ? (
          <AppText style={[styles.sub, { color: c.badFg, fontWeight: '700' }]} numberOfLines={2}>
            {item.alert.note ?? item.alert.title}
          </AppText>
        ) : (
          <AppText style={[styles.sub, { color: c.mut }]} numberOfLines={1}>
            <AppText style={[styles.sub, { color: tone.fg, fontWeight: '700' }]}>{LEVEL_TEXT[item.level]}</AppText>
            {` · ${shortGap(Math.max(0, now - item.checkedAt))} ago`}
          </AppText>
        )}
      </View>
      <View style={[styles.score, { backgroundColor: tone.bg }]}>
        <AppText style={[styles.scoreText, { color: tone.fg }]}>{item.score === null ? '?' : item.score}</AppText>
      </View>
      <Pressable
        accessibilityLabel={`Stop watching ${item.name ?? item.symbol ?? 'this token'}`}
        hitSlop={10}
        onPress={() => remove.mutate(item.address)}
      >
        <MaterialIcons name="notifications-off" size={19} color={c.mut} />
      </Pressable>
    </Pressable>
  )
}

/** The watched tokens with their latest state. Renders nothing until something is being watched. */
export function WatchlistSection({ now, onOpen }: { now: number; onOpen: (address: string) => void }) {
  const { c } = useTheme()
  const watchlist = useWatchlist()
  const list = watchlist.data ?? []
  if (list.length === 0) return null
  // Tokens with a fresh alert come first.
  const sorted = [...list].sort((a, b) => Number(Boolean(b.alert)) - Number(Boolean(a.alert)))
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.head}>
        <AppText style={styles.section}>Watchlist</AppText>
        <AppText style={[styles.sub, { color: c.mut }]}>
          {list.length} of {MAX_WATCHED}
        </AppText>
      </View>
      <View style={[cardSurface(c), styles.list]}>
        {sorted.map((item, index) => (
          <Rise key={item.address} delay={Math.min(index, 6) * 60}>
            <Row item={item} now={now} onOpen={onOpen} />
          </Rise>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  section: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
  list: { borderRadius: 24, overflow: 'hidden', paddingVertical: 6 },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  dot: { borderRadius: 7, borderWidth: 2, height: 14, position: 'absolute', right: -2, top: -2, width: 14 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  sub: { fontSize: 13, lineHeight: 18 },
  score: {
    alignItems: 'center',
    borderRadius: 14,
    height: 36,
    justifyContent: 'center',
    minWidth: 44,
    paddingHorizontal: 8,
  },
  scoreText: { fontSize: 14, fontWeight: '800', lineHeight: 19 },
})
