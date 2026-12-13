/**
 * The caller's address for rate limiting. Render's edge (Cloudflare) sets cf-connecting-ip and
 * overwrites any value a client sends, so it is preferred. The first x-forwarded-for entry is
 * whatever the client claims, so it is only a fallback for running without that edge.
 */
export function clientIp(req) {
  const header = (name) =>
    String(req.headers[name] ?? '')
      .split(',')[0]
      .trim()
  return (
    header('cf-connecting-ip') ||
    header('true-client-ip') ||
    header('x-forwarded-for') ||
    req.socket?.remoteAddress ||
    'unknown'
  )
}
