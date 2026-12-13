import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Linking, StyleSheet, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { ScanUiCard } from '@/components/scan/scan-ui-card'
import { useTheme } from '@/components/theme/theme-provider'
import { useWatchlist } from '@/components/watch/use-watchlist'
import { alertsAllowed, requestAlerts, sendAlert } from '@/lib/alerts'
import { MAX_WATCHED } from '@/lib/watchlist'
import { showToast } from '@/utils/show-toast'

/** Notification status for watchlist alerts, with a way to try one out. */
export function SettingsUiAlerts() {
  const { c } = useTheme()
  const client = useQueryClient()
  const allowed = useQuery({ queryKey: ['alerts-allowed'], queryFn: alertsAllowed })
  const watchlist = useWatchlist()
  const count = watchlist.data?.length ?? 0
  const on = allowed.data === true

  async function test() {
    const granted = on || (await requestAlerts())
    await client.invalidateQueries({ queryKey: ['alerts-allowed'] })
    if (!granted) {
      showToast('Notifications are turned off for TokenLens.', 'long')
      return
    }
    const sent = await sendAlert({
      title: 'Test alert from TokenLens',
      body: 'This is what a watchlist alert looks like. Nothing changed on your tokens.',
    })
    if (!sent) showToast('The test alert could not be shown.', 'long')
  }

  return (
    <ScanUiCard title="Risk alerts" style={{ gap: 14 }}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: on ? c.okBg : c.primarySoft }]}>
          <MaterialIcons
            name={on ? 'notifications-active' : 'notifications-none'}
            size={22}
            color={on ? c.okFg : c.primaryInk}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={styles.strong}>{on ? 'Notifications are on' : 'Notifications are off'}</AppText>
          <AppText style={[styles.note, { color: c.mut }]}>
            {count > 0
              ? `Watching ${count} of ${MAX_WATCHED} tokens. They are re-checked about every 15 minutes, and whenever you open the app.`
              : 'Open any token report and turn on "Alert me if this gets riskier" to watch it.'}
          </AppText>
        </View>
      </View>
      <AppButton variant="outline" onPress={() => void test()}>
        Send a test alert
      </AppButton>
      {allowed.data === false ? (
        <AppButton variant="plain" onPress={() => void Linking.openSettings().catch(() => {})}>
          Open notification settings
        </AppButton>
      ) : null}
      <AppText style={[styles.note, { color: c.mut }]}>
        Android decides when background checks run. For timely alerts, set the app&apos;s battery use to &quot;No
        restrictions&quot;.
      </AppText>
    </ScanUiCard>
  )
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  icon: { alignItems: 'center', borderRadius: 14, height: 44, justifyContent: 'center', width: 44 },
  strong: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  note: { fontSize: 13, lineHeight: 19 },
})
