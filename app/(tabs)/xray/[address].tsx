import { useLocalSearchParams } from 'expo-router'
import { XrayFeatureReport } from '@/components/xray/xray-feature-report'

export default function XrayReportScreen() {
  const { address } = useLocalSearchParams<{ address: string }>()
  return <XrayFeatureReport address={address} />
}
