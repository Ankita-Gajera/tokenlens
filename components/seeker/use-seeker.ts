import AsyncStorage from '@react-native-async-storage/async-storage'
import { toPublicKey } from '@/utils/to-public-key'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { fromUint8Array, toUint8Array } from 'js-base64'
import { api, type SeekerResult, withServerRetry } from '@/lib/api'

const key = (address: string) => `tokenlens:seeker:v1:${address}`

export interface SeekerStatus {
  verified: boolean
  mint: string | null
  at: number
}

/** The last verification result for this wallet, remembered on the phone. */
export function useSeekerStatus(address: string | undefined) {
  return useQuery({
    queryKey: ['seeker-status', address],
    enabled: Boolean(address),
    staleTime: Infinity,
    queryFn: async (): Promise<SeekerStatus | null> => {
      try {
        const raw = await AsyncStorage.getItem(key(address!))
        return raw ? (JSON.parse(raw) as SeekerStatus) : null
      } catch {
        return null
      }
    },
  })
}

/**
 * The wallet returns base64 text, and the wallet library hands that text over as bytes without
 * decoding it. Decode it here so the server receives the real message and signature bytes.
 */
function walletBytes(value: Uint8Array): Uint8Array {
  const text = String.fromCharCode(...value)
  return /^[A-Za-z0-9+/_-]+={0,2}$/.test(text) ? toUint8Array(text) : value
}

/**
 * Prove wallet ownership with a Sign In With Solana message that carries a server nonce, then
 * let the server check onchain that the wallet holds a Seeker Genesis Token.
 */
export function useVerifySeeker() {
  const { signIn } = useMobileWallet()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (): Promise<SeekerResult & { address: string }> => {
      const payload = await withServerRetry(() => api.seekerNonce())
      const output = await signIn({
        domain: payload.domain,
        uri: payload.uri,
        statement: payload.statement,
        nonce: payload.nonce,
        issuedAt: payload.issuedAt,
        expirationTime: payload.expirationTime,
      })
      const address = toPublicKey(output.account.address).toBase58()
      const body = {
        address,
        signedMessage: fromUint8Array(walletBytes(new Uint8Array(output.signedMessage))),
        signature: fromUint8Array(walletBytes(new Uint8Array(output.signature))),
      }
      const result = await withServerRetry(() => api.seekerVerify(body))
      const status: SeekerStatus = {
        verified: result.verified,
        mint: result.verified ? result.mint : null,
        at: Date.now(),
      }
      await AsyncStorage.setItem(key(address), JSON.stringify(status)).catch(() => {})
      client.setQueryData(['seeker-status', address], status)
      return { ...result, address }
    },
  })
}

export const seekerReasonText: Record<string, string> = {
  no_sgt: 'This wallet does not hold a Seeker Genesis Token. It comes with every Seeker phone.',
  bad_signature: 'The wallet signature could not be verified. Please try again.',
  expired_nonce: 'The sign-in request expired. Please try again.',
  wrong_domain: 'The sign-in message was for a different site. Please try again.',
  wrong_address: 'The signed message did not match this wallet. Please try again.',
  invalid_address: 'That wallet address is not valid.',
}
