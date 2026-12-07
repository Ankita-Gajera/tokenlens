import { LAMPORTS_PER_SOL, VersionedTransaction } from '@solana/web3.js'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { fromUint8Array, toUint8Array } from 'js-base64'
import { api } from '@/lib/api'

/** Live quote for spending `sol` SOL on `mint`. Refreshes while the panel is open. */
export function useSwapQuote({ mint, sol, enabled }: { mint: string; sol: number; enabled: boolean }) {
  const { account } = useMobileWallet()
  const taker = account?.address.toString()
  return useQuery({
    queryKey: ['swap-quote', mint, sol, taker],
    queryFn: () => api.order({ mint, taker: taker!, lamports: Math.round(sol * LAMPORTS_PER_SOL) }),
    enabled: enabled && Boolean(taker),
    refetchInterval: 20_000,
    staleTime: 10_000,
    retry: false,
  })
}

/**
 * Buy flow: fetch a fresh order, have the wallet sign it through Mobile Wallet Adapter,
 * then hand the signed transaction back to Jupiter, which lands and confirms it.
 */
export function useBuyToken({ mint }: { mint: string }) {
  const { account, signTransaction } = useMobileWallet()

  return useMutation({
    mutationKey: ['buy-token', mint],
    mutationFn: async ({ sol }: { sol: number }) => {
      if (!account) throw new Error('Connect a wallet first.')
      // Orders expire within seconds, so never sign the one that was only used for display.
      const order = await api.order({
        mint,
        taker: account.address.toString(),
        lamports: Math.round(sol * LAMPORTS_PER_SOL),
      })
      const transaction = VersionedTransaction.deserialize(toUint8Array(order.transaction))
      const signed = await signTransaction(transaction)
      const result = await api.execute({
        signedTransaction: fromUint8Array(signed.serialize()),
        requestId: order.requestId,
      })
      if (result.status !== 'Success' || !result.signature) {
        throw new Error(result.error ?? 'The swap did not go through.')
      }
      return { signature: result.signature, outAmount: result.outputAmount ?? order.outAmount }
    },
  })
}
