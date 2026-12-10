import { VersionedTransaction } from '@solana/web3.js'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { fromUint8Array, toUint8Array } from 'js-base64'
import { type PayToken, toBaseUnits } from '@/constants/tokens'
import { api, withServerRetry } from '@/lib/api'

/** Live quote for spending `amount` of `pay` (SOL or SKR) on `mint`. Refreshes while the panel is open. */
export function useSwapQuote({
  mint,
  amount,
  pay,
  enabled,
}: {
  mint: string
  amount: number
  pay: PayToken
  enabled: boolean
}) {
  const { account } = useMobileWallet()
  const taker = account?.address.toString()
  return useQuery({
    queryKey: ['swap-quote', mint, amount, pay, taker],
    queryFn: () => api.order({ mint, taker: taker!, amount: toBaseUnits(amount, pay), pay }),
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
    mutationFn: async ({ amount, pay }: { amount: number; pay: PayToken }) => {
      if (!account) throw new Error('Connect a wallet first.')
      // Orders expire within seconds, so never sign the one that was only used for display.
      const order = await withServerRetry(() =>
        api.order({ mint, taker: account.address.toString(), amount: toBaseUnits(amount, pay), pay }),
      )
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
