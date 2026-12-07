import { PublicKey } from '@solana/web3.js'

const BASE58_RUN = /[1-9A-HJ-NP-Za-km-z]{32,44}/g

export function isSolanaAddress(value: string): boolean {
  if (value.length < 32 || value.length > 44) return false
  try {
    return new PublicKey(value).toBytes().length === 32
  } catch {
    return false
  }
}

/**
 * Pull a token mint address out of whatever a QR code or the clipboard contains:
 *  - a bare address
 *  - a Solana Pay URI (solana:<recipient>?spl-token=<mint>), where the mint wins
 *  - a link from an explorer, DEX or launchpad that has the address in its path or query
 */
export function extractTokenAddress(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  if (isSolanaAddress(text)) return text

  const splToken = text.match(/[?&]spl-token=([1-9A-HJ-NP-Za-km-z]{32,44})/)
  if (splToken && isSolanaAddress(splToken[1])) return splToken[1]

  const candidates = text.match(BASE58_RUN) ?? []
  // Prefer the last match: in URLs the token usually comes after the pool or route segments.
  for (const candidate of candidates.reverse()) {
    if (isSolanaAddress(candidate)) return candidate
  }
  return null
}
