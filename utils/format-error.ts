export function formatError(error: unknown) {
  if (error instanceof Error) {
    return error.message
  }
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message)
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error
  }
  return 'Unknown error occurred'
}

/** Mobile Wallet Adapter reports a missing wallet app with a long technical message; say it plainly. */
export function formatWalletError(error: unknown) {
  const message = formatError(error)
  if (/no installed wallet/i.test(message)) {
    return 'No Solana wallet app found on this phone. Install Phantom or Solflare, then try again.'
  }
  return message
}
