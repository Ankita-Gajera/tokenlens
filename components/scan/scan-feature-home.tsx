import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import Clipboard from '@react-native-clipboard/clipboard'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { AppView } from '@/components/app-view'
import { AppConfig } from '@/constants/app-config'
import { verdictColor } from '@/constants/risk'
import { QUICK_SCANS } from '@/constants/tokens'
import { useThemeColor } from '@/hooks/use-theme-color'
import { extractTokenAddress } from '@/lib/parse-scan'
import { ellipsify } from '@/utils/ellipsify'
import { CoingeckoAttribution } from './coingecko-attribution'
import { useClearRecentScans, useRecentScans } from './use-recent-scans'

export function openReport(address: string) {
  router.push({ pathname: '/(tabs)/scan/[address]', params: { address } })
}

export function ScanFeatureHome() {
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recent = useRecentScans()
  const clearRecent = useClearRecentScans()
  const textColor = useThemeColor({}, 'text')
  const borderColor = useThemeColor({}, 'border')

  function submit(raw: string) {
    const address = extractTokenAddress(raw)
    if (!address) {
      setError('That does not contain a Solana token address.')
      return
    }
    setError(null)
    setInput('')
    openReport(address)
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
          <AppText type="title">{AppConfig.tagline}</AppText>
          <AppText style={{ opacity: 0.7 }}>
            Point your camera at a token QR code, or paste an address, and get the red flags in plain language before
            you spend anything.
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan a token QR code"
          onPress={() => router.push('/(tabs)/scan/camera')}
          style={({ pressed }) => [styles.scan, { backgroundColor: textColor, opacity: pressed ? 0.8 : 1 }]}
        >
          <MaterialIcons name="qr-code-scanner" size={56} color={borderColor} />
          <AppText lightColor="#fff" darkColor="#11181C" style={styles.scanLabel}>
            Scan QR code
          </AppText>
        </Pressable>

        <View style={{ gap: 8 }}>
          <View style={[styles.inputRow, { borderColor: error ? '#d64545' : borderColor }]}>
            <TextInput
              accessibilityLabel="Token address"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(value) => {
                setInput(value)
                setError(null)
              }}
              onSubmitEditing={() => submit(input)}
              placeholder="Paste token address or link"
              placeholderTextColor="#8a9299"
              returnKeyType="search"
              style={[styles.input, { color: textColor }]}
              value={input}
            />
            {input ? (
              <Pressable
                accessibilityLabel="Check this token"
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
        </View>

        <View style={{ gap: 8 }}>
          <AppText style={styles.recentSub}>Quick checks</AppText>
          <View style={styles.chips}>
            {QUICK_SCANS.map((item) => (
              <Pressable
                key={item.mint}
                accessibilityRole="button"
                accessibilityLabel={`Check ${item.label} (${item.symbol})`}
                onPress={() => openReport(item.mint)}
                style={({ pressed }) => [styles.chip, { borderColor, opacity: pressed ? 0.6 : 1 }]}
              >
                <AppText type="defaultSemiBold">${item.symbol}</AppText>
                <AppText style={styles.recentSub}>{item.label}</AppText>
              </Pressable>
            ))}
          </View>
        </View>

        {recent.data?.length ? (
          <View style={{ gap: 4 }}>
            <View style={styles.recentHeader}>
              <AppText type="subtitle">Recent scans</AppText>
              <AppButton variant="plain" onPress={() => clearRecent.mutate()}>
                Clear
              </AppButton>
            </View>
            {recent.data.map((item) => (
              <Pressable
                key={item.address}
                accessibilityRole="button"
                onPress={() => openReport(item.address)}
                style={[styles.recent, { borderColor }]}
              >
                <View style={[styles.dot, { backgroundColor: verdictColor(item.level) }]} />
                <View style={{ flex: 1 }}>
                  <AppText type="defaultSemiBold" numberOfLines={1}>
                    {item.symbol ? `$${item.symbol}` : ellipsify(item.address, 6)}
                  </AppText>
                  <AppText style={styles.recentSub} numberOfLines={1}>
                    {item.name ?? 'Unknown token'} · {ellipsify(item.address, 4)}
                  </AppText>
                </View>
                <AppText style={[styles.recentScore, { color: verdictColor(item.level) }]}>
                  {item.score === null ? '?' : item.score}
                </AppText>
              </Pressable>
            ))}
            <CoingeckoAttribution />
          </View>
        ) : null}
      </ScrollView>
    </AppView>
  )
}

const styles = StyleSheet.create({
  content: { gap: 20, padding: 16, paddingBottom: 40 },
  scan: { alignItems: 'center', borderRadius: 24, gap: 8, justifyContent: 'center', paddingVertical: 36 },
  scanLabel: { fontSize: 18, fontWeight: '700' },
  inputRow: { alignItems: 'center', borderRadius: 14, borderWidth: 1, flexDirection: 'row', paddingLeft: 14 },
  input: { flex: 1, fontSize: 16, minHeight: 52 },
  go: { alignItems: 'center', height: 52, justifyContent: 'center', width: 52 },
  error: { color: '#d64545', fontSize: 14 },
  recentHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  recent: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
  },
  recentSub: { fontSize: 13, lineHeight: 18, opacity: 0.65 },
  recentScore: { fontSize: 18, fontWeight: '800' },
  dot: { borderRadius: 6, height: 12, width: 12 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 6,
  },
})
