// Web build: the browser already provides crypto; only Buffer (used by @solana/web3.js) is missing.
import { Buffer } from 'buffer'

globalThis.Buffer = globalThis.Buffer ?? Buffer
