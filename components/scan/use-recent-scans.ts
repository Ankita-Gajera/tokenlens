import AsyncStorage from '@react-native-async-storage/async-storage'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ScanReport } from '@/lib/api'
import { rememberScan, type RecentScan } from '@/lib/scan-history'

export type { RecentScan } from '@/lib/scan-history'

const KEY = 'tokenlens:recent-scans:v1'

async function load(): Promise<RecentScan[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function useRecentScans() {
  return useQuery({ queryKey: ['recent-scans'], queryFn: load, staleTime: Infinity })
}

export function useRememberScan() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (report: ScanReport) => {
      const next = rememberScan(await load(), report, Date.now())
      await AsyncStorage.setItem(KEY, JSON.stringify(next))
      return next
    },
    onSuccess: (next) => client.setQueryData(['recent-scans'], next),
  })
}

export function useClearRecentScans() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => AsyncStorage.removeItem(KEY),
    onSuccess: () => client.setQueryData(['recent-scans'], []),
  })
}
