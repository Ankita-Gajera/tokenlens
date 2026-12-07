import { useQuery } from '@tanstack/react-query'
import { api, ApiError } from '@/lib/api'

export function useScanReport(address: string) {
  return useQuery({
    queryKey: ['scan', address],
    queryFn: () => api.scan(address),
    staleTime: 30_000,
    retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
  })
}
