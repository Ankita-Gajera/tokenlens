import { clusterApiUrl } from '@solana/web3.js'
import { Cluster } from '@/components/cluster/cluster'
import { ClusterNetwork } from '@/components/cluster/cluster-network'

/**
 * Public, non-secret configuration. EXPO_PUBLIC_* values are bundled into the APK,
 * so never put an API key here. Coingecko and Jupiter keys live on the proxy (see /server).
 */
const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '')
const mainnetRpc = process.env.EXPO_PUBLIC_MAINNET_RPC_URL || clusterApiUrl('mainnet-beta')

export class AppConfig {
  static name = 'TokenLens'
  static tagline = 'Scan before you buy'
  /**
   * Identity shown by the wallet when connecting and signing in. The proxy's own address is used,
   * and the proxy serves the app icon at /icon.png (the wallet resolves `icon` relative to `uri`).
   */
  static uri = apiUrl || 'https://example.com'
  static icon = apiUrl ? 'icon.png' : undefined
  /** Base URL of the TokenLens proxy, e.g. https://tokenlens-proxy.onrender.com */
  static apiUrl = apiUrl
  static clusters: Cluster[] = [
    {
      id: 'solana:mainnet',
      name: 'Mainnet',
      endpoint: mainnetRpc,
      network: ClusterNetwork.Mainnet,
    },
    {
      id: 'solana:devnet',
      name: 'Devnet',
      endpoint: clusterApiUrl('devnet'),
      network: ClusterNetwork.Devnet,
    },
  ]
}
