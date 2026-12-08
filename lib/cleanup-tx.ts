import { createBurnCheckedInstruction, createCloseAccountInstruction } from '@solana/spl-token'
import { PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import type { CleanupCandidate } from '@/lib/api'

/** Accounts per transaction: each needs a burn (if not empty) and a close, and must fit 1232 bytes. */
export const ACCOUNTS_PER_TX = 8
/** Wallets accept a limited number of transactions per request; keep each run small. */
export const MAX_ACCOUNTS_PER_RUN = 40

/** Burn whatever is left (spam tokens), then close the account so its rent returns to the owner. */
export function cleanupInstructions(owner: PublicKey, candidate: CleanupCandidate): TransactionInstruction[] {
  const account = new PublicKey(candidate.pubkey)
  const program = new PublicKey(candidate.program)
  const instructions: TransactionInstruction[] = []
  if (candidate.amount !== '0') {
    instructions.push(
      createBurnCheckedInstruction(
        account,
        new PublicKey(candidate.mint),
        owner,
        BigInt(candidate.amount),
        candidate.decimals,
        [],
        program,
      ),
    )
  }
  instructions.push(createCloseAccountInstruction(account, owner, owner, [], program))
  return instructions
}

/**
 * Group candidates into small transactions. Accounts of the two token programs are kept in
 * separate transactions, so one unusual Token-2022 account cannot make a whole batch fail.
 */
export function buildCleanupTransactions(
  owner: PublicKey,
  candidates: CleanupCandidate[],
  blockhash: string,
): { transaction: VersionedTransaction; accounts: CleanupCandidate[] }[] {
  const byProgram = new Map<string, CleanupCandidate[]>()
  for (const candidate of candidates.slice(0, MAX_ACCOUNTS_PER_RUN)) {
    byProgram.set(candidate.program, [...(byProgram.get(candidate.program) ?? []), candidate])
  }
  const batches: { transaction: VersionedTransaction; accounts: CleanupCandidate[] }[] = []
  for (const group of byProgram.values()) {
    for (let i = 0; i < group.length; i += ACCOUNTS_PER_TX) {
      const accounts = group.slice(i, i + ACCOUNTS_PER_TX)
      const message = new TransactionMessage({
        payerKey: owner,
        recentBlockhash: blockhash,
        instructions: accounts.flatMap((candidate) => cleanupInstructions(owner, candidate)),
      }).compileToV0Message()
      batches.push({ transaction: new VersionedTransaction(message), accounts })
    }
  }
  return batches
}
