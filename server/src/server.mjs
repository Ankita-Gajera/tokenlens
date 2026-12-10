import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createApp } from './app.mjs'
import { createCoingecko } from './coingecko.mjs'
import { createJupiter } from './jupiter.mjs'
import { buildAssetLinks } from './assetlinks.mjs'
import { createSeeker } from './seeker.mjs'
import { createSolana, PUBLIC_RPC } from './solana.mjs'

const {
  COINGECKO_API_KEY,
  COINGECKO_PLAN = 'pro',
  JUPITER_API_KEY,
  SOLANA_RPC_URL,
  ANDROID_PACKAGE = 'com.tokenlens.app',
  ANDROID_CERT_SHA256,
  PORT = '8787',
} = process.env

if (!COINGECKO_API_KEY) {
  console.warn('COINGECKO_API_KEY is not set. Requests will be keyless and heavily rate limited.')
}

const solana = createSolana({ urls: [SOLANA_RPC_URL, PUBLIC_RPC] })

const handle = createApp({
  coingecko: createCoingecko({ apiKey: COINGECKO_API_KEY, plan: COINGECKO_API_KEY ? COINGECKO_PLAN : 'demo' }),
  jupiter: createJupiter({ apiKey: JUPITER_API_KEY }),
  solana,
  seeker: createSeeker({ rpc: solana.rpc }),
  icon: readIcon(),
  assetLinks: buildAssetLinks(ANDROID_PACKAGE, ANDROID_CERT_SHA256),
})

function readIcon() {
  try {
    return readFileSync(new URL('../public/icon.png', import.meta.url))
  } catch {
    return null
  }
}

const server = createServer(async (req, res) => {
  try {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 16_384) {
        res.writeHead(413).end()
        return
      }
      chunks.push(chunk)
    }
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
    // Behind Render's proxy the connection is plain HTTP; the original scheme is in x-forwarded-proto.
    const proto =
      String(req.headers['x-forwarded-proto'] ?? 'http')
        .split(',')[0]
        .trim() === 'https'
        ? 'https'
        : 'http'
    const request = new Request(`${proto}://${req.headers.host ?? 'localhost'}${req.url}`, {
      method: req.method,
      headers: { 'content-type': req.headers['content-type'] ?? 'application/json' },
      body: hasBody ? Buffer.concat(chunks) : undefined,
    })
    const forwarded = String(req.headers['x-forwarded-for'] ?? '')
      .split(',')[0]
      .trim()
    const response = await handle(request, { ip: forwarded || req.socket.remoteAddress || 'unknown' })
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    console.error(error)
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'Unexpected server error.' }))
  }
})

server.listen(Number(PORT), () => console.log(`tokenlens-proxy listening on :${PORT}`))
