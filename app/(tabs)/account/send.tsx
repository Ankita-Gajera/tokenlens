import { useRouter } from 'expo-router'
import { toPublicKey } from '@/utils/to-public-key'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AccountFeatureSend } from '@/components/account/account-feature-send'
import { AppView } from '@/components/app-view'

export default function Send() {
  const router = useRouter()
  const { account } = useMobileWallet()

  if (!account) {
    return router.replace('/(tabs)/account')
  }

  return (
    <AppView style={{ flex: 1, paddingHorizontal: 20, paddingTop: 12 }}>
      <AccountFeatureSend address={toPublicKey(account.address)} />
    </AppView>
  )
}
