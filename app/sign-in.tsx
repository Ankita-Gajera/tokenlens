import MaterialIcons from '@expo/vector-icons/MaterialIcons'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AppButton } from '@/components/app-button'
import { AppText } from '@/components/app-text'
import { useAuth } from '@/components/auth/auth-provider'
import { cardSurface, useStyles, useTheme } from '@/components/theme/theme-provider'
import { Gauge } from '@/components/ui/gauge'
import { Rise } from '@/components/ui/rise'
import { TokenLogo } from '@/components/ui/token-logo'
import { AppConfig } from '@/constants/app-config'
import type { ThemeColors } from '@/constants/theme'
import { SAMPLE_LOGOS } from '@/constants/tokens'
import { formatWalletError } from '@/utils/format-error'

/** A thin violet line that sweeps down the sample report, like a scanner pass. */
function ScanSweep({ height }: { height: number }) {
  const { c, reduceMotion } = useTheme()
  const [value] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (reduceMotion || height <= 0) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1200),
        Animated.timing(value, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(2400),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [height, reduceMotion, value])
  if (reduceMotion || height <= 0) return null
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        backgroundColor: c.primary,
        height: 2,
        left: 0,
        opacity: value.interpolate({ inputRange: [0, 0.08, 0.92, 1], outputRange: [0, 1, 1, 0] }),
        position: 'absolute',
        right: 0,
        top: 0,
        transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) }],
      }}
    />
  )
}

/** The hero: what a finished scan looks like, so the first screen shows the product itself. */
function SampleReport() {
  const { c } = useTheme()
  const styles = useStyles(makeStyles)
  const [height, setHeight] = useState(0)
  return (
    <View style={styles.hero} accessible accessibilityLabel="Example: Jupiter scored 70 out of 100. Be careful.">
      <Rise delay={80} style={styles.backWrap}>
        <View style={[cardSurface(c), styles.backCard]}>
          <TokenLogo uri={SAMPLE_LOGOS.PYTH} symbol="PYTH" size={36} />
          <View style={{ flex: 1 }}>
            <AppText style={styles.rowTitle}>Pyth Network</AppText>
            <AppText style={[styles.rowSub, { color: c.okFg }]}>No major red flags</AppText>
          </View>
          <View style={[styles.score, { backgroundColor: c.okBg }]}>
            <AppText style={[styles.scoreText, { color: c.okFg }]}>92</AppText>
          </View>
        </View>
      </Rise>
      <Rise delay={220}>
        <View
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          style={[cardSurface(c), styles.frontCard, { boxShadow: c.shadowRaised }]}
        >
          <View style={styles.row}>
            <TokenLogo uri={SAMPLE_LOGOS.JUP} symbol="JUP" size={44} />
            <View style={{ flex: 1 }}>
              <AppText style={styles.name}>Jupiter</AppText>
              <AppText style={[styles.rowSub, { color: c.mut }]}>JUP · JUPy…DvCN</AppText>
            </View>
          </View>
          <Gauge score={70} color={c.warn} width={176} />
          <AppText style={[styles.verdict, { color: c.warnFg }]}>Be careful</AppText>
          <View style={[styles.checks, { borderTopColor: c.line }]}>
            <View style={styles.check}>
              <View style={[styles.dot, { backgroundColor: c.warn }]} />
              <AppText style={styles.checkText}>Top 10 wallets hold 65% of supply</AppText>
            </View>
            <View style={styles.check}>
              <View style={[styles.dot, { backgroundColor: c.ok }]} />
              <AppText style={styles.checkText}>Supply is fixed and cannot be frozen</AppText>
            </View>
          </View>
          <ScanSweep height={height} />
        </View>
      </Rise>
    </View>
  )
}

export default function SignIn() {
  const { c, isDark } = useTheme()
  const styles = useStyles(makeStyles)
  const { continueAsGuest } = useAuth()
  const { connect } = useMobileWallet()
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slow, setSlow] = useState(false)

  // If the wallet never hands control back, explain the most common cause instead of spinning.
  useEffect(() => {
    if (!isSigningIn) return
    const timer = setTimeout(() => setSlow(true), 15_000)
    return () => clearTimeout(timer)
  }, [isSigningIn])

  // Plain Mobile Wallet Adapter authorization: the most widely supported way to connect.
  // Signing happens later, when the user buys, cleans up or verifies a Seeker.
  async function handleConnect() {
    if (isSigningIn) {
      return
    }
    setError(null)
    setSlow(false)
    setIsSigningIn(true)
    try {
      await connect()
      // Enter the app straight away; the connected account is already stored by the wallet library.
      continueAsGuest()
      router.replace('/')
    } catch (err) {
      setError(`Could not connect: ${formatWalletError(err)}`)
    } finally {
      setIsSigningIn(false)
    }
  }

  return (
    <LinearGradient colors={isDark ? [c.bg, c.bg, c.primarySoft] : [c.primarySoft, c.bg, c.bg]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.brand}>
            <View style={styles.mark}>
              <MaterialIcons name="search" size={20} color={c.onPrimary} />
            </View>
            <AppText style={styles.brandName}>{AppConfig.name}</AppText>
          </View>

          <SampleReport />

          <View>
            <Rise delay={320}>
              <AppText style={styles.title}>Scan before{'\n'}you buy.</AppText>
              <AppText style={styles.lead}>
                Check any Solana token or wallet for red flags in seconds, explained in plain language.
              </AppText>
            </Rise>
            <Rise delay={420} style={styles.actions}>
              {error ? <AppText style={styles.error}>{error}</AppText> : null}
              {isSigningIn && slow ? (
                <AppText style={styles.hint}>
                  Waiting for your wallet. If it did not come back to TokenLens, set TokenLens battery usage to No
                  restrictions in Android settings, then try again.
                </AppText>
              ) : null}
              <AppButton variant="filled" disabled={isSigningIn} onPress={() => void handleConnect()}>
                {isSigningIn ? 'Connecting…' : 'Connect wallet'}
              </AppButton>
              <AppButton
                variant="plain"
                disabled={isSigningIn}
                onPress={() => {
                  continueAsGuest()
                  router.replace('/')
                }}
              >
                Continue without a wallet
              </AppButton>
            </Rise>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  )
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: {
      flexGrow: 1,
      gap: 20,
      justifyContent: 'space-between',
      alignSelf: 'center',
      maxWidth: 560,
      paddingBottom: 12,
      paddingHorizontal: 24,
      paddingTop: 12,
      width: '100%',
    },
    brand: { alignItems: 'center', flexDirection: 'row', gap: 8 },
    mark: {
      alignItems: 'center',
      backgroundColor: c.primary,
      borderRadius: 10,
      height: 30,
      justifyContent: 'center',
      width: 30,
    },
    brandName: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2, lineHeight: 22 },
    hero: { alignSelf: 'center', maxWidth: 340, paddingTop: 62, width: '100%' },
    backWrap: { left: 18, position: 'absolute', right: 18, top: 0 },
    backCard: {
      alignItems: 'center',
      borderRadius: 22,
      flexDirection: 'row',
      gap: 12,
      paddingBottom: 40,
      paddingHorizontal: 16,
      paddingTop: 12,
      transform: [{ rotate: '-3deg' }],
    },
    frontCard: { borderRadius: 28, gap: 6, overflow: 'hidden', padding: 18 },
    row: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 6 },
    name: { fontSize: 17, fontWeight: '800', lineHeight: 22 },
    rowTitle: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
    rowSub: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
    score: { alignItems: 'center', borderRadius: 19, height: 38, justifyContent: 'center', width: 38 },
    scoreText: { fontSize: 13, fontWeight: '800', lineHeight: 18 },
    verdict: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, lineHeight: 26, textAlign: 'center' },
    checks: { borderTopWidth: 1, gap: 8, marginTop: 8, paddingTop: 12 },
    check: { alignItems: 'center', flexDirection: 'row', gap: 10 },
    dot: { borderRadius: 4, height: 8, width: 8 },
    checkText: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 20 },
    title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.9, lineHeight: 40 },
    lead: { color: c.mut, fontSize: 16, lineHeight: 24, marginTop: 12 },
    actions: { gap: 4, marginTop: 24 },
    error: { color: c.badFg, fontSize: 14, lineHeight: 20, marginBottom: 8, textAlign: 'center' },
    hint: { color: c.mut, fontSize: 13, lineHeight: 18, marginBottom: 8, textAlign: 'center' },
  })
