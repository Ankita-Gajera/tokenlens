export const SOL_MINT = 'So11111111111111111111111111111111111111112'
/** SKR, the Seeker ecosystem token from Solana Mobile. */
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'

export type PayToken = 'SOL' | 'SKR'

/** What a buyer can pay with, and the amounts offered as one-tap presets. */
export const PAY_TOKENS: Record<PayToken, { mint: string; decimals: number; presets: number[] }> = {
  SOL: { mint: SOL_MINT, decimals: 9, presets: [0.01, 0.05, 0.1, 0.5] },
  SKR: { mint: SKR_MINT, decimals: 6, presets: [100, 500, 1000, 5000] },
}

export const toBaseUnits = (amount: number, pay: PayToken) => Math.round(amount * 10 ** PAY_TOKENS[pay].decimals)

const CG = 'https://coin-images.coingecko.com/coins/images'

/**
 * One-tap scans on the home screen: the Seeker token first, then two well-known tokens.
 * `logo` is only a first paint; the home screen refreshes logo and price by mint address.
 */
export const QUICK_SCANS = [
  { symbol: 'SKR', label: 'Seeker', mint: SKR_MINT, logo: `${CG}/70974/large/seeker-logo.jpg` },
  {
    symbol: 'JUP',
    label: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    logo: `${CG}/34188/large/jup.png`,
  },
  {
    symbol: 'BONK',
    label: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    logo: `${CG}/28600/large/bonk.jpg`,
  },
]

/** Logos for the sample report on the welcome screen. */
export const SAMPLE_LOGOS = { JUP: `${CG}/34188/large/jup.png`, PYTH: `${CG}/31924/large/pyth.png` }
