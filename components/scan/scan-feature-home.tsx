import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import Clipboard from '@react-native-clipboard/clipboard'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Animated, Easing, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { AppText } from '@/components/app-text'
import { WalletPill } from '@/components/solana/wallet-pill'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import { Rise } from '@/components/ui/rise'
import { Screen } from '@/components/ui/screen'
import { TokenLogo } from '@/components/ui/token-logo'
import { verdictTone } from '@/constants/risk'
import { Font, type ThemeColors } from '@/constants/theme'
import { QUICK_SCANS } from '@/constants/tokens'
import type { VerdictLevel } from '@/lib/api'
import { formatPrice } from '@/lib/format'
import { extractTokenAddress } from '@/lib/parse-scan'
import { ellipsify } from '@/utils/ellipsify'
import { CoingeckoAttribution } from './coingecko-attribution'
import { useClipboardAddress } from './use-clipboard-address'
import { useClearRecentScans, useRecentScans } from './use-recent-scans'
import { useTokenCards } from './use-token-cards'
import { WatchlistSection } from '@/components/watch/watchlist-section'

export function openReport(address: string) {
  router.push({ pathname: '/(tabs)/scan/[address]', params: { address } })
}

const VERDICT_LABEL: Record<VerdictLevel, string> = {
  low: 'No major red flags',
  medium: 'Be careful',
  high: 'High risk',
  unknown: 'Not rated',
}

/** The viewfinder on the scan card, with a line that moves the way a scanner does. */
function Viewfinder() {
  const { reduceMotion } = useTheme()
  const [value] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (reduceMotion) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [reduceMotion, value])
  const corner = { borderColor: '#FFFFFF', height: 22, position: 'absolute' as const, width: 22 }
  return (
    <View style={{ height: 84, width: 84 }}>
      <View style={[corner, { borderLeftWidth: 3.5, borderTopLeftRadius: 10, borderTopWidth: 3.5, left: 0, top: 0 }]} />
      <View
        style={[corner, { borderRightWidth: 3.5, borderTopRightRadius: 10, borderTopWidth: 3.5, right: 0, top: 0 }]}
      />
      <View
        style={[
          corner,
          { borderBottomLeftRadius: 10, borderBottomWidth: 3.5, borderLeftWidth: 3.5, bottom: 0, left: 0 },
        ]}
      />
      <View
        style={[
          corner,
          { borderBottomRightRadius: 10, borderBottomWidth: 3.5, borderRightWidth: 3.5, bottom: 0, right: 0 },
        ]}
      />
      <Animated.View
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 2,
          height: 3,
          left: 14,
          position: 'absolute',
          right: 14,
          top: 14,
          transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, 53] }) }],
        }}
      />
    </View>
  )
}

export function ScanFeatureHome() {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(() => Date.now())
  const recent = useRecentScans()
  const clearRecent = useClearRecentScans()
  const cards = useTokenCards(QUICK_SCANS.map((item) => item.mint))
  const { account } = useMobileWallet()
  // A token someone just copied in another app is offered in one tap; the user's own wallet never is.
  const copied = useClipboardAddress([account?.address?.toString()])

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
    <Screen label="TokenLens" title="Check a token" right={<WalletPill />}>
      <Rise>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan a token QR code"
          onPress={() => router.push('/(tabs)/scan/camera')}
          style={({ pressed }) => [styles.hero, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
        >
          <View style={styles.heroGlow} />
          <View style={{ flex: 1, gap: 6 }}>
            <AppText style={styles.heroTitle}>Scan a token{'\n'}QR code</AppText>
            <AppText style={styles.heroSub}>Get a safety report before you spend.</AppText>
            <View style={styles.heroButton}>
              <MaterialIcons name="photo-camera" size={19} color="#4B2BD6" />
              <AppText style={styles.heroButtonText}>Open camera</AppText>
            </View>
          </View>
          <Viewfinder />
        </Pressable>
      </Rise>

      <Rise delay={60} style={{ gap: 8, marginTop: -10 }}>
        <View style={[cardSurface(c), styles.inputRow, error ? { borderColor: c.bad, borderWidth: 1.5 } : null]}>
          <MaterialIcons name="search" size={21} color={c.mut} />
          <TextInput
            accessibilityLabel="Token address"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(value) => {
              setInput(value)
              setError(null)
            }}
            onSubmitEditing={() => submit(input)}
            placeholder="Token address or link"
            placeholderTextColor={c.mut}
            returnKeyType="search"
            style={styles.input}
            value={input}
          />
          {input ? (
            <Pressable
              accessibilityLabel="Check this token"
              hitSlop={8}
              onPress={() => submit(input)}
              style={[styles.pasteButton, { backgroundColor: c.primary }]}
            >
              <AppText style={[styles.pasteText, { color: c.onPrimary }]}>Check</AppText>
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
        {copied.address && !input ? (
          <View style={styles.copied} accessibilityRole="alert">
            <MaterialIcons name="content-paste-go" size={20} color={c.primaryInk} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText style={styles.copiedTitle}>Address on your clipboard</AppText>
              <AppText style={styles.copiedSub} numberOfLines={1}>
                {ellipsify(copied.address, 6)}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Check the copied token"
              hitSlop={6}
              onPress={() => {
                const address = copied.address
                copied.dismiss()
                if (address) openReport(address)
              }}
              style={[styles.pasteButton, { backgroundColor: c.primary }]}
            >
              <AppText style={[styles.pasteText, { color: c.onPrimary }]}>Check</AppText>
            </Pressable>
            <Pressable accessibilityLabel="Dismiss" hitSlop={10} onPress={copied.dismiss}>
              <MaterialIcons name="close" size={18} color={c.mut} />
            </Pressable>
          </View>
        ) : null}
      </Rise>

      <View style={{ gap: 12 }}>
        <AppText style={styles.section}>Popular checks</AppText>
        <View style={styles.tiles}>
          {QUICK_SCANS.map((item, index) => {
            const card = cards[item.mint]
            return (
              <Rise key={item.mint} delay={120 + index * 70} style={{ flex: 1 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Check ${item.label} (${item.symbol})`}
                  onPress={() => openReport(item.mint)}
                  style={({ pressed }) => [cardSurface(c), styles.tile, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
                >
                  <TokenLogo uri={card?.imageUrl ?? item.logo} symbol={item.symbol} size={40} />
                  <AppText style={styles.tileSymbol}>{item.symbol}</AppText>
                  <AppText style={styles.tileSub} numberOfLines={1}>
                    {card?.priceUsd != null ? formatPrice(card.priceUsd) : item.label}
                  </AppText>
                </Pressable>
              </Rise>
            )
          })}
        </View>
      </View>

      <WatchlistSection now={openedAt} onOpen={openReport} />

      <View style={{ gap: 12 }}>
        <View style={styles.sectionRow}>
          <AppText style={styles.section}>Recent scans</AppText>
          {recent.data?.length ? (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => clearRecent.mutate()}>
              <AppText style={styles.clear}>Clear</AppText>
            </Pressable>
          ) : null}
        </View>
        {recent.data?.length ? (
          <View style={[cardSurface(c), styles.list]}>
            {recent.data.map((item, index) => {
              const tone = verdictTone(c, item.level)
              return (
                <Rise key={item.address} delay={Math.min(index, 6) * 60}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openReport(item.address)}
                    style={({ pressed }) => [styles.row, pressed ? { backgroundColor: c.primarySoft } : null]}
                  >
                    <TokenLogo uri={item.imageUrl} symbol={item.symbol} size={42} />
                    <View style={{ flex: 1 }}>
                      <AppText style={styles.rowTitle} numberOfLines={1}>
                        {item.name ?? item.symbol ?? ellipsify(item.address, 6)}
                      </AppText>
                      <AppText style={[styles.rowSub, { color: tone.fg }]} numberOfLines={1}>
                        {VERDICT_LABEL[item.level]}
                        {typeof item.prev?.score === 'number' &&
                        typeof item.score === 'number' &&
                        item.prev.score !== item.score
                          ? ` · was ${item.prev.score}`
                          : ''}
                      </AppText>
                    </View>
                    <View style={[styles.score, { backgroundColor: tone.bg }]}>
                      <AppText style={[styles.scoreText, { color: tone.fg }]}>
                        {item.score === null ? '?' : item.score}
                      </AppText>
                    </View>
                  </Pressable>
                </Rise>
              )
            })}
          </View>
        ) : (
          <View style={[cardSurface(c), styles.empty]}>
            <View style={styles.emptyIcon}>
              <MaterialIcons name="history" size={22} color={c.primaryInk} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText style={styles.rowTitle}>Nothing scanned yet</AppText>
              <AppText style={[styles.rowSub, { color: c.mut, fontWeight: '500' }]}>
                Tokens you check appear here with their score.
              </AppText>
            </View>
          </View>
        )}
        <CoingeckoAttribution />
      </View>
    </Screen>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    hero: {
      alignItems: 'center',
      backgroundColor: c.primary,
      borderCurve: 'continuous',
      borderRadius: 28,
      boxShadow: '0 18px 36px rgba(108,71,255,0.32)',
      flexDirection: 'row',
      gap: 12,
      overflow: 'hidden',
      padding: 22,
    },
    heroGlow: {
      backgroundColor: 'rgba(255,255,255,0.10)',
      borderRadius: 100,
      height: 200,
      position: 'absolute',
      right: -50,
      top: -60,
      width: 200,
    },
    heroTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', letterSpacing: -0.4, lineHeight: 27 },
    heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 14, lineHeight: 20 },
    heroButton: {
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: '#FFFFFF',
      borderRadius: 24,
      flexDirection: 'row',
      gap: 8,
      height: 46,
      marginTop: 10,
      paddingLeft: 14,
      paddingRight: 18,
    },
    heroButtonText: { color: '#4B2BD6', fontSize: 15, fontWeight: '800', lineHeight: 20 },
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
    copied: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 18,
      flexDirection: 'row',
      gap: 10,
      paddingLeft: 14,
      paddingRight: 12,
      paddingVertical: 10,
    },
    copiedTitle: { color: c.ink, fontSize: 14, fontWeight: '700', lineHeight: 19 },
    copiedSub: { color: c.mut, fontSize: 13, lineHeight: 18 },
    section: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 24 },
    sectionRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    clear: { color: c.primaryInk, fontSize: 14, fontWeight: '700', lineHeight: 20 },
    tiles: { flexDirection: 'row', gap: 10 },
    tile: { borderRadius: 22, padding: 14 },
    tileSymbol: { fontSize: 15, fontWeight: '800', lineHeight: 20, marginTop: 10 },
    tileSub: { color: c.mut, fontSize: 13, lineHeight: 18 },
    list: { borderRadius: 24, overflow: 'hidden', paddingVertical: 6 },
    row: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: 12,
      minHeight: 64,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    rowTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
    rowSub: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
    score: { alignItems: 'center', borderRadius: 21, height: 42, justifyContent: 'center', width: 42 },
    scoreText: { fontSize: 14, fontWeight: '800', lineHeight: 18 },
    empty: { alignItems: 'center', borderRadius: 24, flexDirection: 'row', gap: 12, padding: 16 },
    emptyIcon: {
      alignItems: 'center',
      backgroundColor: c.primarySoft,
      borderRadius: 14,
      height: 42,
      justifyContent: 'center',
      width: 42,
    },
  })
