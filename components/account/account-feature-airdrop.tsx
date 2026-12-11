import { AppButton } from '@/components/app-button'
import { toPublicKey } from '@/utils/to-public-key'
import { useTheme } from '@/components/theme/theme-provider'
import { AppText } from '@/components/app-text'
import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import React from 'react'
import { ActivityIndicator, View } from 'react-native'
import { useRequestAirdrop } from '@/components/account/use-request-airdrop'

export function AccountFeatureAirdrop({ back }: { back: () => void }) {
  const { account } = useMobileWallet()
  const { c } = useTheme()
  const amount = 1
  const requestAirdrop = useRequestAirdrop({
    address: account ? toPublicKey(account.address) : (undefined as unknown as PublicKey),
  })

  return (
    <View style={{ gap: 18 }}>
      <AppText style={{ color: c.mut, fontSize: 15, lineHeight: 22 }}>
        Request 1 test SOL for the connected wallet. This works on Devnet only.
      </AppText>
      {requestAirdrop.isPending ? (
        <ActivityIndicator color={c.primary} />
      ) : (
        <AppButton
          disabled={requestAirdrop.isPending}
          onPress={() => {
            requestAirdrop
              .mutateAsync(amount)
              .then(() => {
                console.log(`Requested airdrop of ${amount} SOL to ${account?.address}`)
                back()
              })
              .catch((err) => console.log(`Error requesting airdrop: ${err}`, err))
          }}
          variant="filled"
        >
          Request airdrop
        </AppButton>
      )}
      {requestAirdrop.isError ? (
        <AppText style={{ color: c.badFg, fontSize: 13, lineHeight: 19 }}>{`${requestAirdrop.error.message}`}</AppText>
      ) : null}
    </View>
  )
}
