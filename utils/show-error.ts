import { formatWalletError } from '@/utils/format-error'
import { showToast } from '@/utils/show-toast'

/** Surface a failed wallet or RPC action to the user instead of leaving it in the console. */
export function showError(title: string, error: unknown) {
  showToast(`${title}: ${formatWalletError(error)}`, 'long')
}
