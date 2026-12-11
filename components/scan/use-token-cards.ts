import { useQuery } from '@tanstack/react-query'
import { api, type TokenCard } from '@/lib/api'

/**
 * Logo, name and price for a handful of tokens, as a map keyed by mint address so a logo can
 * never land on the wrong token. Purely decorative data: on any failure the map is empty and
 * callers fall back to what they already know.
 */
export function useTokenCards(mints: string[], enabled = true) {
  const key = [...mints].sort().join(',')
  const query = useQuery({
    queryKey: ['token-cards', key],
    queryFn: async () => {
      const { tokens } = await api.tokens(mints)
      return Object.fromEntries(tokens.map((token) => [token.mint, token])) as Record<string, TokenCard>
    },
    enabled: enabled && mints.length > 0 && mints.length <= 12,
    retry: false,
    staleTime: 60_000,
  })
  return query.data ?? {}
}
