/**
 * Digital Asset Links tying this server's domain (the app's wallet identity) to the Android app.
 * ANDROID_CERT_SHA256 is the release signing certificate fingerprint, e.g. "AB:CD:...", comma-separated
 * if there is more than one. It is public information, not a secret.
 */
export function buildAssetLinks(packageName, fingerprints) {
  const list = String(fingerprints ?? '')
    .split(',')
    .map((f) => f.trim().toUpperCase())
    .filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f))
  if (list.length === 0) return null
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
      target: { namespace: 'android_app', package_name: packageName, sha256_cert_fingerprints: list },
    },
  ]
}
