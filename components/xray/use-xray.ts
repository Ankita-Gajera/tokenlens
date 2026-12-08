import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@solana/spl-token'
import { Connection, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { useQuery } from '@tanstack/react-query'
import { AppConfig } from '@/constants/app-config'
import { api, ApiError, isServerWaking } from '@/lib/api'

/** The server accepts at most 80 holdings per request. */
const MAX_HOLDINGS = 80

// Balances are always read from mainnet, whatever cluster the wallet tab is set to.
let mainnet: Connection | null = null
function mainnetConnection() {
  mainnet ??= new Connection(AppConfig.clusters[0].endpoint, 'confirmed')
  return mainnet
}

/**
 * Read a wallet's public balances straight from Solana. Nothing is signed and no wallet
 * connection is needed, so this works for any address.
 */
export async function readHoldings(address: string) {
  const owner = new PublicKey(address)
  const connection = mainnetConnection()
  const [lamports, legacy, token2022] = await Promise.all([
    connection.getBalance(owner),
    connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
    connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }),
  ])

  const amounts = new Map<string, number>()
  for (const { account } of [...legacy.value, ...token2022.value]) {
    const info = account.data.parsed?.info
    const amount = Number(info?.tokenAmount?.uiAmount ?? 0)
    const decimals = Number(info?.tokenAmount?.decimals ?? 0)
    // Skip empty accounts, and NFTs (indivisible tokens), which have no market to check.
    if (!info?.mint || !(amount > 0) || decimals === 0) continue
    amounts.set(info.mint, (amounts.get(info.mint) ?? 0) + amount)
  }

  const holdings = [...amounts].map(([mint, amount]) => ({ mint, amount }))
  return {
    solAmount: lamports / LAMPORTS_PER_SOL,
    holdings: holdings.slice(0, MAX_HOLDINGS),
    skipped: Math.max(0, holdings.length - MAX_HOLDINGS),
  }
}

export function useXray(address: string) {
  return useQuery({
    queryKey: ['xray', address],
    enabled: Boolean(address),
    staleTime: 30_000,
    queryFn: async () => {
      // Route 1: the server reads the wallet (it can use a private RPC whose key never ships in the app).
      try {
        const result = await api.xrayAddress(address)
        return result.empty
          ? { empty: true as const, skipped: 0, report: null, seekerVerified: false }
          : {
              empty: false as const,
              skipped: result.skipped,
              report: result.report,
              seekerVerified: Boolean(result.seekerVerified),
            }
      } catch (error) {
        const serverCannotRead = error instanceof ApiError && (error.code === 'rpc_unavailable' || error.status === 404)
        if (!serverCannotRead) throw error
      }
      // Route 2: this phone reads the wallet from the public Solana RPC and sends the balances.
      let wallet
      try {
        wallet = await readHoldings(address)
      } catch {
        throw new ApiError(0, 'Could not read this wallet from Solana right now. Please try again in a moment.')
      }
      if (wallet.holdings.length === 0 && wallet.solAmount === 0) {
        return { empty: true as const, skipped: 0, report: null, seekerVerified: false }
      }
      const report = await api.xray({ holdings: wallet.holdings, solAmount: wallet.solAmount })
      return { empty: false as const, skipped: wallet.skipped, report, seekerVerified: false }
    },
    retry: (count, error) => {
      if (isServerWaking(error)) return count < 15
      return !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1
    },
    retryDelay: (count, error) => (isServerWaking(error) ? 5000 : 1500),
  })
}
