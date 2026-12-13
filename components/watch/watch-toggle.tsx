import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import type { ScanReport } from '@/lib/api'
import { isWatched, MAX_WATCHED } from '@/lib/watchlist'
import { showToast } from '@/utils/show-toast'
import { useToggleWatch, useWatchlist } from './use-watchlist'

/** One row on a report: watch this token and get an alert when it gets riskier. */
export function WatchToggle({ report }: { report: ScanReport }) {
  const { c } = useTheme()
  const watchlist = useWatchlist()
  const toggle = useToggleWatch()
  const watching = isWatched(watchlist.data ?? [], report.address)

  function onPress() {
    toggle.mutate(report, {
      onSuccess: (result) => {
        if (result.watching) {
          showToast(
            result.notifications
              ? 'Watching. You will get an alert if it gets riskier.'
              : 'Watching. Notifications are off, so changes show in the app.',
            'long',
          )
        } else if (result.reason === 'full') {
          showToast(`You can watch up to ${MAX_WATCHED} tokens. Remove one first.`, 'long')
        } else {
          showToast('Stopped watching')
        }
      },
      onError: () => showToast('Could not update your watchlist'),
    })
  }

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: watching, busy: toggle.isPending }}
      accessibilityLabel="Alert me if this token gets riskier"
      disabled={toggle.isPending}
      onPress={onPress}
      style={({ pressed }) => [cardSurface(c), styles.card, { opacity: pressed || toggle.isPending ? 0.75 : 1 }]}
    >
      <View style={[styles.badge, { backgroundColor: watching ? c.primary : c.primarySoft }]}>
        <MaterialIcons
          name={watching ? 'notifications-active' : 'notifications-none'}
          size={20}
          color={watching ? c.onPrimary : c.primaryInk}
        />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText style={styles.title}>{watching ? 'Watching this token' : 'Alert me if this gets riskier'}</AppText>
        <AppText style={[styles.sub, { color: c.mut }]}>
          {watching
            ? 'Checked in the background. Tap to stop.'
            : 'A notification when the score, liquidity or ability to sell drops.'}
        </AppText>
      </View>
      <View style={[styles.track, { backgroundColor: watching ? c.primary : c.fill }]}>
        <View style={[styles.knob, { alignSelf: watching ? 'flex-end' : 'flex-start' }]} />
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', borderRadius: 24, flexDirection: 'row', gap: 12, padding: 16 },
  badge: { alignItems: 'center', borderRadius: 14, height: 40, justifyContent: 'center', width: 40 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  sub: { fontSize: 13, lineHeight: 18 },
  track: { borderRadius: 14, height: 28, justifyContent: 'center', padding: 3, width: 48 },
  knob: { backgroundColor: '#FFFFFF', borderRadius: 11, height: 22, width: 22 },
})
