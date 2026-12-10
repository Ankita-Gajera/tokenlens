/**
 * Seeker Genesis Token (SGT) verification, following Solana Mobile's "detecting Seeker users"
 * recipe: the server issues a single-use nonce, the wallet signs a Sign In With Solana message
 * containing it (proving ownership of the address), and the server then checks onchain that the
 * address holds a Token-2022 token that is a member of the SGT group.
 */
import { createPublicKey, randomBytes, verify } from 'node:crypto'
import { base58Decode, isSolanaAddress } from './address.mjs'
import { TOKEN_2022_PROGRAM } from './solana.mjs'

/** Group (and metadata) address of the Seeker Genesis Token collection, per Solana Mobile docs. */
export const SGT_GROUP = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te'
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

/** Check an ed25519 signature made by a Solana address. */
export function verifySolanaSignature(address, message, signature) {
  const raw = base58Decode(address)
  if (!raw || raw.length !== 32 || signature.length !== 64) return false
  const key = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, raw]), format: 'der', type: 'spki' })
  return verify(null, message, key, signature)
}

/**
 * Mobile Wallet Adapter returns the signed message and signature as base64 text, and some client
 * libraries pass that text on as bytes without decoding it, so what reaches the server can be
 * base64 of the bytes or base64 of that base64 text. Return both readings; the caller keeps the
 * one whose signature verifies.
 */
export function decodeCandidates(value) {
  const once = Buffer.from(String(value), 'base64')
  const candidates = [once]
  const text = once.toString('latin1')
  if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(text)) candidates.push(Buffer.from(text, 'base64'))
  return candidates
}

/** Pull the fields we check out of a Sign In With Solana message. */
export function parseSiwsMessage(text) {
  const lines = text.split('\n')
  const header = lines[0]?.match(/^(.+) wants you to sign in with your Solana account:$/)
  const field = (name) => text.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1]?.trim() ?? null
  return {
    domain: header?.[1] ?? null,
    address: lines[1]?.trim() ?? null,
    nonce: field('Nonce'),
    expirationTime: field('Expiration Time'),
  }
}

/** True when a parsed mint account is a member of the Seeker Genesis Token group. */
export function isSgtMintAccount(account) {
  if (!account || account.owner !== TOKEN_2022_PROGRAM) return false
  const extensions = account.data?.parsed?.info?.extensions ?? []
  return extensions.some((ext) => ext?.extension === 'tokenGroupMember' && ext?.state?.group === SGT_GROUP)
}

export function createSeeker({
  rpc,
  now = () => Date.now(),
  nonceTtlMs = 10 * 60_000,
  verifiedTtlMs = 30 * 24 * 3600_000,
}) {
  const nonces = new Map()
  const verified = new Map()

  function sweep(map) {
    const t = now()
    for (const [key, expiresAt] of map)
      if (typeof expiresAt === 'number' ? expiresAt < t : expiresAt.expiresAt < t) map.delete(key)
  }

  /** Mints of the address's Token-2022 accounts holding exactly one indivisible token. */
  async function sgtMints(address) {
    const accounts = await rpc('getTokenAccountsByOwner', [
      address,
      { programId: TOKEN_2022_PROGRAM },
      { encoding: 'jsonParsed' },
    ])
    const mints = [
      ...new Set(
        (accounts?.value ?? [])
          .map((entry) => entry?.account?.data?.parsed?.info)
          .filter((info) => info?.tokenAmount?.amount === '1' && Number(info?.tokenAmount?.decimals) === 0)
          .map((info) => info.mint),
      ),
    ].slice(0, 100)
    if (mints.length === 0) return []
    const result = await rpc('getMultipleAccounts', [mints, { encoding: 'jsonParsed' }])
    return mints.filter((_, index) => isSgtMintAccount(result?.value?.[index]))
  }

  return {
    /** Issue a single-use sign-in payload for this server's domain. */
    issueNonce(domain, uri) {
      sweep(nonces)
      if (nonces.size > 10_000) nonces.clear()
      const nonce = randomBytes(12).toString('hex')
      const issued = now()
      nonces.set(nonce, issued + nonceTtlMs)
      return {
        domain,
        uri,
        nonce,
        statement: 'Verify that this wallet holds a Seeker Genesis Token to unlock Seeker features in TokenLens.',
        issuedAt: new Date(issued).toISOString(),
        expirationTime: new Date(issued + nonceTtlMs).toISOString(),
      }
    },

    /** Verify the signed sign-in message, then check SGT ownership. */
    async verify({ domain, address, signedMessage, signature }) {
      if (!isSolanaAddress(address)) return { verified: false, reason: 'invalid_address' }
      // Find the encoding in which the signature actually verifies (see decodeCandidates).
      let message = null
      for (const m of decodeCandidates(signedMessage)) {
        for (const sig of decodeCandidates(signature)) {
          if (sig.length === 64 && verifySolanaSignature(address, m, sig)) {
            message = m
            break
          }
        }
        if (message) break
      }
      if (!message) return { verified: false, reason: 'bad_signature' }
      const fields = parseSiwsMessage(message.toString('utf8'))
      if (fields.domain !== domain) return { verified: false, reason: 'wrong_domain' }
      if (fields.address !== address) return { verified: false, reason: 'wrong_address' }
      const expiresAt = fields.nonce ? nonces.get(fields.nonce) : undefined
      if (!expiresAt || expiresAt < now()) return { verified: false, reason: 'expired_nonce' }
      nonces.delete(fields.nonce)

      const mints = await sgtMints(address)
      if (mints.length === 0) return { verified: false, reason: 'no_sgt' }
      verified.set(address, { mint: mints[0], expiresAt: now() + verifiedTtlMs })
      return { verified: true, mint: mints[0] }
    },

    isVerified(address) {
      const entry = verified.get(address)
      return Boolean(entry && entry.expiresAt > now())
    },

    /** Public check of a single mint, useful for testing against known tokens. */
    async isSgtMint(mint) {
      const result = await rpc('getMultipleAccounts', [[mint], { encoding: 'jsonParsed' }])
      return isSgtMintAccount(result?.value?.[0])
    },
  }
}
