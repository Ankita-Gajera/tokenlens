/**
 * Minimal Solana JSON-RPC reader for wallet balances. Tries each endpoint in order, so a
 * private RPC (SOLANA_RPC_URL, key kept on the server) can be backed by the public one.
 */
import { UpstreamError } from './coingecko.mjs'

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
export const PUBLIC_RPC = 'https://api.mainnet-beta.solana.com'

/** Sum balances per mint, skipping empty accounts and NFTs (indivisible tokens have no market). */
export function parseHoldings(tokenAccountLists) {
  const amounts = new Map()
  for (const list of tokenAccountLists) {
    for (const entry of list ?? []) {
      const info = entry?.account?.data?.parsed?.info
      const amount = Number(info?.tokenAmount?.uiAmount ?? 0)
      const decimals = Number(info?.tokenAmount?.decimals ?? 0)
      if (!info?.mint || !(amount > 0) || decimals === 0) continue
      amounts.set(info.mint, (amounts.get(info.mint) ?? 0) + amount)
    }
  }
  return [...amounts].map(([mint, amount]) => ({ mint, amount }))
}

export function createSolana({ urls, fetchImpl = fetch, timeoutMs = 12000 }) {
  const endpoints = [...new Set(urls.filter(Boolean))]

  async function call(url, method, params) {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const body = await response.json().catch(() => null)
    if (!response.ok || !body || body.error) {
      throw new UpstreamError(response.ok ? 502 : response.status, `Solana RPC ${method} failed`)
    }
    return body.result
  }

  async function readFrom(url, address) {
    const [balance, legacy, token2022] = await Promise.all([
      call(url, 'getBalance', [address]),
      call(url, 'getTokenAccountsByOwner', [address, { programId: TOKEN_PROGRAM }, { encoding: 'jsonParsed' }]),
      call(url, 'getTokenAccountsByOwner', [address, { programId: TOKEN_2022_PROGRAM }, { encoding: 'jsonParsed' }]),
    ])
    return {
      solAmount: Number(balance?.value ?? 0) / 1e9,
      holdings: parseHoldings([legacy?.value, token2022?.value]),
    }
  }

  return {
    /** SOL and token balances of any wallet. Throws when every endpoint refuses. */
    async readHoldings(address) {
      let lastError = new UpstreamError(502, 'No Solana RPC endpoint is configured')
      for (const url of endpoints) {
        try {
          return await readFrom(url, address)
        } catch (error) {
          lastError = error
        }
      }
      throw lastError
    },
  }
}
