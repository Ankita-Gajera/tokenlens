import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import Clipboard from '@react-native-clipboard/clipboard'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { AppView } from '@/components/app-view'
import { CoingeckoAttribution } from '@/components/scan/coingecko-attribution'
import { useThemeColor } from '@/hooks/use-theme-color'
import { extractTokenAddress } from '@/lib/parse-scan'
import { ellipsify } from '@/utils/ellipsify'

function openXray(address: string) {
  router.push({ pathname: '/(tabs)/xray/[address]', params: { address } })
}

export function XrayFeatureHome() {
  const { account } = useMobileWallet()
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const textColor = useThemeColor({}, 'text')
  const borderColor = useThemeColor({}, 'border')

  function submit(raw: string) {
    // Wallet and token addresses share one format, so the same parser applies.
    const address = extractTokenAddress(raw)
    if (!address) {
      setError('That does not contain a Solana wallet address.')
      return
    }
    setError(null)
    setInput('')
    openXray(address)
  }

  async function paste() {
    const text = await Clipboard.getString()
    if (!text.trim()) {
      setError('Your clipboard is empty.')
      return
    }
    submit(text)
  }

  return (
    <AppView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          <AppText type="title">Wallet X-ray</AppText>
          <AppText style={{ opacity: 0.7 }}>
            Check every token in a wallet at once and see how much of its value sits in risky tokens. It is read-only:
            nothing is signed, and it works for any wallet address.
          </AppText>
        </View>

        {account ? (
          <AppButton variant="filled" onPress={() => openXray(account.address.toString())}>
            X-ray my wallet ({ellipsify(account.address.toString(), 4)})
          </AppButton>
        ) : null}

        <View style={{ gap: 8 }}>
          <View style={[styles.inputRow, { borderColor: error ? '#d64545' : borderColor }]}>
            <TextInput
              accessibilityLabel="Wallet address"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(value) => {
                setInput(value)
                setError(null)
              }}
              onSubmitEditing={() => submit(input)}
              placeholder="Paste any wallet address"
              placeholderTextColor="#8a9299"
              returnKeyType="search"
              style={[styles.input, { color: textColor }]}
              value={input}
            />
            {input ? (
              <Pressable
                accessibilityLabel="X-ray this wallet"
                hitSlop={10}
                onPress={() => submit(input)}
                style={styles.go}
              >
                <MaterialIcons name="arrow-forward" size={24} color={textColor} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityLabel="Paste from clipboard"
                hitSlop={10}
                onPress={() => void paste()}
                style={styles.go}
              >
                <MaterialIcons name="content-paste" size={22} color={textColor} />
              </Pressable>
            )}
          </View>
          {error ? <AppText style={styles.error}>{error}</AppText> : null}
          <AppButton variant="tinted" onPress={() => router.push('/(tabs)/xray/camera')}>
            Scan a wallet QR code
          </AppButton>
        </View>

        <CoingeckoAttribution />
      </ScrollView>
    </AppView>
  )
}

const styles = StyleSheet.create({
  content: { gap: 20, padding: 16, paddingBottom: 40 },
  inputRow: { alignItems: 'center', borderRadius: 14, borderWidth: 1, flexDirection: 'row', paddingLeft: 14 },
  input: { flex: 1, fontSize: 16, minHeight: 52 },
  go: { alignItems: 'center', height: 52, justifyContent: 'center', width: 52 },
  error: { color: '#d64545', fontSize: 14 },
})
