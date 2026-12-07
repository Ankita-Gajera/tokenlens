/**
 * Jupiter Swap API v2 (order + execute).
 * Docs: https://developers.jup.ag/docs/swap/order-and-execute
 */
import { UpstreamError } from './coingecko.mjs'

const BASE = 'https://api.jup.ag/swap/v2'
export const SOL_MINT = 'So11111111111111111111111111111111111111112'

export function createJupiter({ apiKey, fetchImpl = fetch, timeoutMs = 12000 }) {
  const headers = { accept: 'application/json' }
  if (apiKey) headers['x-api-key'] = apiKey

  return {
    /** Quote SOL -> token and get an unsigned transaction for `taker` to sign. */
    async order({ outputMint, amountLamports, taker, slippageBps }) {
      const url = new URL(`${BASE}/order`)
      url.searchParams.set('inputMint', SOL_MINT)
      url.searchParams.set('outputMint', outputMint)
      url.searchParams.set('amount', String(amountLamports))
      url.searchParams.set('taker', taker)
      // @solana/web3.js v1 can only deserialize legacy and v0 transactions.
      url.searchParams.set('maxSupportedTransactionVersion', '0')
      if (slippageBps !== undefined) url.searchParams.set('slippageBps', String(slippageBps))
      const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body) {
        throw new UpstreamError(
          response.status,
          body?.error ?? body?.errorMessage ?? `Jupiter responded ${response.status}`,
        )
      }
      if (!body.transaction) {
        throw new UpstreamError(422, body.errorMessage ?? 'No swap route could be built for this token and amount.')
      }
      return {
        transaction: body.transaction,
        requestId: body.requestId,
        inAmount: body.inAmount,
        outAmount: body.outAmount,
        otherAmountThreshold: body.otherAmountThreshold,
        slippageBps: body.slippageBps,
        priceImpactPct: typeof body.priceImpact === 'number' ? body.priceImpact : null,
        router: body.router ?? null,
        routeLabels: (body.routePlan ?? []).map((step) => step?.swapInfo?.label).filter(Boolean),
      }
    },

    /** Hand the wallet-signed transaction back to Jupiter, which lands and confirms it. */
    async execute({ signedTransaction, requestId }) {
      const response = await fetchImpl(`${BASE}/execute`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ signedTransaction, requestId }),
        signal: AbortSignal.timeout(30000),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || !body) {
        throw new UpstreamError(response.status, body?.error ?? `Jupiter responded ${response.status}`)
      }
      return {
        status: body.status,
        signature: body.signature ?? null,
        error: body.error ?? null,
        code: body.code ?? null,
        outputAmount: body.outputAmountResult ?? body.totalOutputAmount ?? null,
      }
    },
  }
}
