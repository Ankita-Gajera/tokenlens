import { useLocalSearchParams } from 'expo-router'
import { ScanFeatureReport } from '@/components/scan/scan-feature-report'

export default function ScanReportScreen() {
  const { address } = useLocalSearchParams<{ address: string }>()
  return <ScanFeatureReport address={address} />
}
