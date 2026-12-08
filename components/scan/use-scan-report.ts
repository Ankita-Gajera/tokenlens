import { useQuery } from '@tanstack/react-query'
import { api, ApiError, isServerWaking } from '@/lib/api'

export function useScanReport(address: string) {
  return useQuery({
    queryKey: ['scan', address],
    queryFn: () => api.scan(address),
    staleTime: 30_000,
    retry: (count, error) => {
      // A sleeping server can take up to a minute to start: keep trying for about 75 seconds.
      if (isServerWaking(error)) return count < 15
      return !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2
    },
    retryDelay: (count, error) => (isServerWaking(error) ? 5000 : Math.min(1000 * 2 ** count, 30_000)),
  })
}
