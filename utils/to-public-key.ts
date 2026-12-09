import { PublicKey } from '@solana/web3.js'

/**
 * The wallet library hands back the connected address as a PublicKey right after connecting, but as a
 * base58 string after it is reloaded from storage. Always turn it into a real PublicKey before use.
 */
export function toPublicKey(address: PublicKey | string): PublicKey {
  return new PublicKey(String(address))
}
