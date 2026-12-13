/**
 * "Can I sell it?" probe. Prices a small buy and then the sale of exactly what that buy returns,
 * both through Jupiter and without any wallet. Honeypots let the buy through and block the sale;
 * taxed or very thin tokens give back much less than went in.
 */
import { SOL_MINT } from './jupiter.mjs'

/** 0.1 SOL: small enough to price on thin pools, large enough to be a realistic first buy. */
export const PROBE_LAMPORTS = 100_000_000

/**
 * Resolves to one of
 *   { status: 'ok', inLamports, backLamports, lossPct }
 *   { status: 'no_sell_route', inLamports }   the buy can be priced, the sale cannot
 *   { status: 'no_buy_route' }                Jupiter cannot trade this token at all
 *   null                                      no answer in time (rate limit, outage): say nothing
 */
export async function probeRoundTrip(
  jupiter,
  mint,
  { lamports = PROBE_LAMPORTS, deadlineMs = 7000, confirmDelayMs = 400 } = {},
) {
  if (typeof jupiter?.quote !== 'function' || mint === SOL_MINT) return null

  const run = async () => {
    const buy = await jupiter.quote({ inputMint: SOL_MINT, outputMint: mint, amount: lamports })
    if (!buy.ok) return { status: 'no_buy_route' }
    const sellQuote = () => jupiter.quote({ inputMint: mint, outputMint: SOL_MINT, amount: buy.outAmount })
    let sell = await sellQuote()
    if (!sell.ok) {
      // "Cannot sell" is a serious claim, so it has to hold twice before it is made.
      await new Promise((resolve) => setTimeout(resolve, confirmDelayMs))
      sell = await sellQuote()
    }
    if (!sell.ok) return { status: 'no_sell_route', inLamports: lamports }
    const back = Number(sell.outAmount)
    if (!Number.isFinite(back) || back <= 0) return { status: 'no_sell_route', inLamports: lamports }
    return {
      status: 'ok',
      inLamports: lamports,
      backLamports: back,
      lossPct: Math.max(0, (1 - back / lamports) * 100),
    }
  }

  let timer
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), deadlineMs)
  })
  try {
    return await Promise.race([run().catch(() => null), deadline])
  } finally {
    clearTimeout(timer)
  }
}
