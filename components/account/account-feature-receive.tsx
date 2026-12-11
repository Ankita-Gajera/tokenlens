import Clipboard from '@react-native-clipboard/clipboard'
import { PublicKey } from '@solana/web3.js'
import { View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppQrCode } from '@/components/app-qr-code'
import { AppText } from '@/components/app-text'
import { cardSurface, useTheme } from '@/components/theme/theme-provider'
import { showToast } from '@/utils/show-toast'

export function AccountFeatureReceive({ address }: { address: PublicKey }) {
  const { c } = useTheme()
  return (
    <View style={{ gap: 18 }}>
      <AppText style={{ color: c.mut, fontSize: 15, lineHeight: 22 }}>
        Send SOL or tokens to this address, or let the sender scan the code.
      </AppText>
      <View style={[cardSurface(c), { alignItems: 'center', borderRadius: 28, gap: 16, padding: 22 }]}>
        <AppQrCode value={address.toString()} />
        <AppText style={{ fontSize: 14, fontWeight: '700', lineHeight: 20, textAlign: 'center' }} selectable>
          {/* Two lines, so the address never runs past the card on a narrow phone. */}
          {`${address.toString().slice(0, 22)}\n${address.toString().slice(22)}`}
        </AppText>
      </View>
      <AppButton
        variant="filled"
        icon="content-copy"
        onPress={() => {
          Clipboard.setString(address.toString())
          showToast('Address copied')
        }}
      >
        Copy address
      </AppButton>
    </View>
  )
}
