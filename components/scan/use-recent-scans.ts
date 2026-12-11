import AsyncStorage from '@react-native-async-storage/async-storage'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ScanReport, VerdictLevel } from '@/lib/api'

const KEY = 'tokenlens:recent-scans:v1'
const MAX = 15

export interface RecentScan {
  address: string
  symbol: string | null
  name: string | null
  /** Missing on scans saved by an older version of the app. */
  imageUrl?: string | null
  level: VerdictLevel
  score: number | null
  at: number
}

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
      const entry: RecentScan = {
        address: report.address,
        symbol: report.symbol,
        name: report.name,
        imageUrl: report.imageUrl,
        level: report.verdict.level,
        score: report.verdict.score,
        at: Date.now(),
      }
      const next = [entry, ...(await load()).filter((item) => item.address !== report.address)].slice(0, MAX)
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
