import { SettingsUiCluster } from '@/components/settings/settings-ui-cluster'
import { AppText } from '@/components/app-text'
import { SettingsAppConfig } from '@/components/settings/settings-app-config'
import { SettingsUiAccount } from '@/components/settings/settings-ui-account'

import { CoingeckoAttribution } from '@/components/scan/coingecko-attribution'
import { AppPage } from '@/components/app-page'

export default function TabSettingsScreen() {
  return (
    <AppPage>
      <SettingsUiAccount />
      <SettingsAppConfig />
      <SettingsUiCluster />
      <AppText type="default" style={{ opacity: 0.5, fontSize: 14 }}>
        Token data and swaps use Solana mainnet. Devnet is available for testing the wallet flow.
      </AppText>
      <CoingeckoAttribution />
    </AppPage>
  )
}
