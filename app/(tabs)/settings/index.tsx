import { ScrollView } from 'react-native'
import { SettingsUiCluster } from '@/components/settings/settings-ui-cluster'
import { AppText } from '@/components/app-text'
import { SettingsUiAccount } from '@/components/settings/settings-ui-account'
import { SeekerCard } from '@/components/seeker/seeker-card'
import { CoingeckoAttribution } from '@/components/scan/coingecko-attribution'
import { AppPage } from '@/components/app-page'

export default function TabSettingsScreen() {
  return (
    <AppPage>
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 32 }}>
        <SettingsUiAccount />
        <SeekerCard />
        <SettingsUiCluster />
        <AppText type="default" style={{ opacity: 0.5, fontSize: 14 }}>
          Token data and swaps use Solana mainnet. Devnet is available for testing the wallet flow.
        </AppText>
        <CoingeckoAttribution />
      </ScrollView>
    </AppPage>
  )
}
