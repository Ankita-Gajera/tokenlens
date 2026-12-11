import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import Clipboard from '@react-native-clipboard/clipboard'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { CoingeckoAttribution } from '@/components/scan/coingecko-attribution'
import { WalletAvatar, WalletPill } from '@/components/solana/wallet-pill'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import { Rise } from '@/components/ui/rise'
import { Screen } from '@/components/ui/screen'
import { Font, type ThemeColors } from '@/constants/theme'
import { extractTokenAddress } from '@/lib/parse-scan'
import { ellipsify } from '@/utils/ellipsify'

function openXray(address: string) {
  router.push({ pathname: '/(tabs)/xray/[address]', params: { address } })
}

const FACTS = [
  { icon: 'visibility', title: 'Read-only', text: 'Balances are public. Nothing is signed or sent.' },
  { icon: 'layers', title: 'Every token at once', text: 'Each holding gets its own risk check and score.' },
  { icon: 'pie-chart', title: 'Value at risk', text: 'See how much of the wallet sits in risky tokens.' },
] as const

export function XrayFeatureHome() {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const { account } = useMobileWallet()
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)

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
    <Screen label="Wallet X-ray" title="Check a whole wallet" right={<WalletPill />}>
      {account ? (
        <Rise>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="X-ray my wallet"
            onPress={() => openXray(account.address.toString())}
            style={({ pressed }) => [cardSurface(c), styles.mine, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
          >
            <WalletAvatar size={44} />
            <View style={{ flex: 1 }}>
              <AppText style={styles.rowTitle}>X-ray my wallet</AppText>
              <AppText style={styles.rowSub}>{ellipsify(account.address.toString(), 6)}</AppText>
            </View>
            <View style={styles.go}>
              <MaterialIcons name="arrow-forward" size={20} color={c.onPrimary} />
            </View>
          </Pressable>
        </Rise>
      ) : null}

      <Rise delay={60} style={{ gap: 10 }}>
        <AppText style={styles.section}>{account ? 'Or check any wallet' : 'Check any wallet'}</AppText>
        <View style={[cardSurface(c), styles.inputRow, error ? { borderColor: c.bad, borderWidth: 1.5 } : null]}>
          <MaterialIcons name="account-balance-wallet" size={20} color={c.mut} />
          <TextInput
            accessibilityLabel="Wallet address"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(value) => {
              setInput(value)
              setError(null)
            }}
            onSubmitEditing={() => submit(input)}
            placeholder="Wallet address"
            placeholderTextColor={c.mut}
            returnKeyType="search"
            style={styles.input}
            value={input}
          />
          {input ? (
            <Pressable
              accessibilityLabel="X-ray this wallet"
              hitSlop={8}
              onPress={() => submit(input)}
              style={[styles.pasteButton, { backgroundColor: c.primary }]}
            >
              <AppText style={[styles.pasteText, { color: c.onPrimary }]}>X-ray</AppText>
            </Pressable>
          ) : (
            <Pressable
              accessibilityLabel="Paste from clipboard"
              hitSlop={8}
              onPress={() => void paste()}
              style={styles.pasteButton}
            >
              <MaterialIcons name="content-paste" size={16} color={c.primaryInk} />
              <AppText style={styles.pasteText}>Paste</AppText>
            </Pressable>
          )}
        </View>
        {error ? <AppText style={styles.error}>{error}</AppText> : null}
        <AppButton variant="tinted" icon="qr-code-scanner" onPress={() => router.push('/(tabs)/xray/camera')}>
          Scan a wallet QR code
        </AppButton>
      </Rise>

      <Rise delay={120}>
        <View style={[cardSurface(c), styles.facts]}>
          {FACTS.map((fact) => (
            <View key={fact.title} style={styles.fact}>
              <View style={styles.factIcon}>
                <MaterialIcons name={fact.icon} size={19} color={c.primaryInk} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText style={styles.rowTitle}>{fact.title}</AppText>
                <AppText style={styles.rowSub}>{fact.text}</AppText>
              </View>
            </View>
          ))}
        </View>
      </Rise>

      <CoingeckoAttribution />
    </Screen>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    mine: { alignItems: 'center', borderRadius: 24, flexDirection: 'row', gap: 14, padding: 16 },
    go: {
      alignItems: 'center',
      backgroundColor: c.primary,
      borderRadius: 20,
      height: 40,
      justifyContent: 'center',
      width: 40,
    },
    section: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
    inputRow: {
      alignItems: 'center',
      borderRadius: 18,
      flexDirection: 'row',
      gap: 10,
      paddingLeft: 16,
      paddingRight: 8,
    },
    input: { color: c.ink, flex: 1, fontFamily: Font[500], fontSize: 15, minHeight: 54, minWidth: 0 },
    pasteButton: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 19,
      flexDirection: 'row',
      gap: 6,
      height: 38,
      paddingHorizontal: 14,
    },
    pasteText: { color: c.primaryInk, fontSize: 14, fontWeight: '700', lineHeight: 19 },
    error: { color: c.badFg, fontSize: 13.5, lineHeight: 19 },
    facts: { borderRadius: 24, gap: 16, padding: 18 },
    fact: { alignItems: 'center', flexDirection: 'row', gap: 12 },
    factIcon: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 12,
      height: 36,
      justifyContent: 'center',
      width: 36,
    },
    rowTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
    rowSub: { color: c.mut, fontSize: 13, lineHeight: 19 },
  })
