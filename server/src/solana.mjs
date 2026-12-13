/**
 * Minimal Solana JSON-RPC client. Tries each endpoint in order, so a private RPC
 * (SOLANA_RPC_URL, key kept on the server) can be backed by the public one.
 */
import { UpstreamError } from './coingecko.mjs'

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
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

/** One row per token account, with everything needed to burn and close it. */
export function parseTokenAccounts(entries, program) {
  const rows = []
  for (const entry of entries ?? []) {
    const info = entry?.account?.data?.parsed?.info
    if (!entry?.pubkey || !info?.mint) continue
    rows.push({
      pubkey: entry.pubkey,
      mint: info.mint,
      program,
      amount: String(info.tokenAmount?.amount ?? '0'),
      decimals: Number(info.tokenAmount?.decimals ?? 0),
      uiAmount: Number(info.tokenAmount?.uiAmount ?? 0),
      lamports: Number(entry.account?.lamports ?? 0),
      frozen: info.state === 'frozen',
      // Accounts whose close authority is someone else cannot be closed by the owner.
      closeAuthority: info.closeAuthority ?? null,
      // Token-2022 accounts holding withheld fees or confidential balances cannot simply be closed.
      blocked: (info.extensions ?? []).some(
        (ext) =>
          ext?.extension === 'confidentialTransferAccount' ||
          (ext?.extension === 'transferFeeAmount' && Number(ext?.state?.withheldAmount ?? 0) > 0),
      ),
    })
  }
  return rows
}

/** Mainnet epochs are a fixed 432,000 slots, so the epoch follows from the slot the data was read at. */
const SLOTS_PER_EPOCH = 432_000

/**
 * The on-chain rules of a token, from a jsonParsed getAccountInfo result of its mint.
 * Token-2022 mints can carry extensions that tax, block or claw back transfers.
 * Returns null when the account is missing or is not a token mint.
 */
export function parseMint(result) {
  const value = result?.value
  const parsed = value?.data?.parsed
  if (!value || parsed?.type !== 'mint' || !parsed.info) return null
  if (value.owner !== TOKEN_PROGRAM && value.owner !== TOKEN_2022_PROGRAM) return null
  const info = parsed.info
  const extensions = new Map((info.extensions ?? []).map((ext) => [ext?.extension, ext?.state ?? {}]))
  const epoch = Math.floor(Number(result?.context?.slot ?? 0) / SLOTS_PER_EPOCH)

  let transferFeeBps = null
  let transferFeeAuthority = null
  const fee = extensions.get('transferFeeConfig')
  if (fee) {
    const newer = fee.newerTransferFee ?? null
    const older = fee.olderTransferFee ?? null
    const active = newer && epoch >= Number(newer.epoch ?? 0) ? newer : (older ?? newer)
    const bps = Number(active?.transferFeeBasisPoints)
    transferFeeBps = Number.isFinite(bps) ? bps : null
    transferFeeAuthority = fee.transferFeeConfigAuthority ?? null
  }

  return {
    token2022: value.owner === TOKEN_2022_PROGRAM,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    transferFeeBps,
    transferFeeAuthority,
    permanentDelegate: extensions.get('permanentDelegate')?.delegate ?? null,
    transferHook: extensions.get('transferHook')?.programId ?? null,
    nonTransferable: extensions.has('nonTransferable'),
    defaultFrozen: extensions.get('defaultAccountState')?.accountState === 'frozen',
  }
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

  /** Run `fn(url)` against each endpoint until one succeeds. */
  async function withFallback(fn) {
    let lastError = new UpstreamError(502, 'No Solana RPC endpoint is configured')
    for (const url of endpoints) {
      try {
        return await fn(url)
      } catch (error) {
        lastError = error
      }
    }
    throw lastError
  }

  const tokenAccountsFrom = (url, address, program) =>
    call(url, 'getTokenAccountsByOwner', [address, { programId: program }, { encoding: 'jsonParsed' }])

  return {
    /** Raw JSON-RPC call with endpoint fallback. */
    rpc: (method, params) => withFallback((url) => call(url, method, params)),

    /** SOL and token balances of any wallet. Throws when every endpoint refuses. */
    readHoldings: (address) =>
      withFallback(async (url) => {
        const [balance, legacy, token2022] = await Promise.all([
          call(url, 'getBalance', [address]),
          tokenAccountsFrom(url, address, TOKEN_PROGRAM),
          tokenAccountsFrom(url, address, TOKEN_2022_PROGRAM),
        ])
        return {
          solAmount: Number(balance?.value ?? 0) / 1e9,
          holdings: parseHoldings([legacy?.value, token2022?.value]),
        }
      }),

    /** Every token account of a wallet, from both token programs. */
    tokenAccounts: (address) =>
      withFallback(async (url) => {
        const [legacy, token2022] = await Promise.all([
          tokenAccountsFrom(url, address, TOKEN_PROGRAM),
          tokenAccountsFrom(url, address, TOKEN_2022_PROGRAM),
        ])
        return [
          ...parseTokenAccounts(legacy?.value, TOKEN_PROGRAM),
          ...parseTokenAccounts(token2022?.value, TOKEN_2022_PROGRAM),
        ]
      }),

    /** On-chain rules of a token mint (authorities and Token-2022 extensions), or null if it is not a mint. */
    mintInfo: (mint) =>
      withFallback(async (url) => parseMint(await call(url, 'getAccountInfo', [mint, { encoding: 'jsonParsed' }]))),

    /** A recent blockhash plus the slot it was read at (Mobile Wallet Adapter's minContextSlot). */
    latestBlockhash: () =>
      withFallback(async (url) => {
        const result = await call(url, 'getLatestBlockhash', [{ commitment: 'confirmed' }])
        return {
          blockhash: result.value.blockhash,
          lastValidBlockHeight: result.value.lastValidBlockHeight,
          minContextSlot: result.context.slot,
        }
      }),

    /** Confirmation state of up to 20 transaction signatures. */
    signatureStatuses: (signatures) =>
      withFallback(async (url) => {
        const result = await call(url, 'getSignatureStatuses', [signatures, { searchTransactionHistory: true }])
        return signatures.map((signature, index) => {
          const status = result?.value?.[index]
          if (!status) return { signature, status: 'pending', error: null }
          if (status.err) return { signature, status: 'failed', error: JSON.stringify(status.err) }
          const done = status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized'
          return { signature, status: done ? 'confirmed' : 'pending', error: null }
        })
      }),
  }
}
