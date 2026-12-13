/**
 * Turns raw Coingecko API onchain data into a plain-language risk report.
 *
 * Everything here is a pure function of the API responses, so it is unit tested
 * without network access (see test/risk.test.mjs).
 */

const num = (value) => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Context findings on established tokens weigh less and never decide the verdict alone. */
const SOFT_WEIGHT = 3
export const ESTABLISHED_LIQUIDITY_USD = 1_000_000
export const ESTABLISHED_HOLDERS = 10_000

export function formatUsd(value) {
  if (value === null) return 'unknown'
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`
  return `$${value.toFixed(value < 10 ? 2 : 0)}`
}

/** "2.7%", "12%": one decimal below ten, whole numbers above. */
export function formatPct(value) {
  const text = value < 10 ? value.toFixed(1).replace(/\.0$/, '') : value.toFixed(0)
  return `${text}%`
}

export function formatAge(ms) {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / 60_000))} minutes`
  if (ms < 2 * DAY) return `${Math.round(ms / HOUR)} hours`
  if (ms < 60 * DAY) return `${Math.round(ms / DAY)} days`
  if (ms < 730 * DAY) return `${Math.round(ms / (30 * DAY))} months`
  return `${(ms / (365 * DAY)).toFixed(1)} years`
}

/** Flatten the JSON:API responses into the fields the checks need. Any input may be null. */
/** Candles arrive newest first as [timestamp, open, high, low, close, volume]. */
export function normalizeChart(ohlcv) {
  const list = ohlcv?.data?.attributes?.ohlcv_list
  if (!Array.isArray(list)) return null
  const points = list
    .map((row) => ({ t: Number(row?.[0]) * 1000, price: num(row?.[4]) }))
    .filter((point) => Number.isFinite(point.t) && point.price !== null && point.price > 0)
    .sort((a, b) => a.t - b.t)
  if (points.length < 2) return null
  const first = points[0].price
  const last = points[points.length - 1].price
  return {
    interval: 'hour',
    points,
    high: Math.max(...points.map((p) => p.price)),
    low: Math.min(...points.map((p) => p.price)),
    changePct: ((last - first) / first) * 100,
  }
}

/** The largest individual trades, and how much of the selling came from a single wallet. */
export function normalizeWhales(tradeRows, limit = 6) {
  if (!Array.isArray(tradeRows) || tradeRows.length === 0) return null
  const rows = []
  const soldBy = new Map()
  let sellVolumeUsd = 0
  for (const row of tradeRows) {
    const a = row.attributes ?? {}
    const usd = num(a.volume_in_usd) ?? 0
    if (a.kind !== 'buy' && a.kind !== 'sell') continue
    rows.push({
      kind: a.kind,
      usd,
      at: a.block_timestamp ?? null,
      wallet: a.tx_from_address ?? null,
      txHash: a.tx_hash ?? null,
    })
    if (a.kind === 'sell' && a.tx_from_address) {
      sellVolumeUsd += usd
      soldBy.set(a.tx_from_address, (soldBy.get(a.tx_from_address) ?? 0) + usd)
    }
  }
  if (rows.length === 0) return null
  let topSeller = null
  for (const [wallet, usd] of soldBy) if (!topSeller || usd > topSeller.usd) topSeller = { wallet, usd }
  return {
    largest: rows.sort((a, b) => b.usd - a.usd).slice(0, limit),
    topSeller: topSeller
      ? { ...topSeller, sharePct: sellVolumeUsd > 0 ? (topSeller.usd / sellVolumeUsd) * 100 : null }
      : null,
  }
}

export function normalize({ address, token, info, pools, holders, trades, ohlcv, chain = null, roundTrip = null }) {
  const t = token?.data?.attributes ?? {}
  const i = info?.data?.attributes ?? {}

  const dexNames = new Map(
    (pools?.included ?? []).filter((x) => x.type === 'dex').map((x) => [x.id, x.attributes?.name]),
  )
  const poolList = (pools?.data ?? []).map((pool) => {
    const a = pool.attributes ?? {}
    const dexId = pool.relationships?.dex?.data?.id ?? null
    return {
      address: a.address,
      name: a.name ?? a.pool_name ?? 'Pool',
      dex: dexNames.get(dexId) ?? dexId,
      liquidityUsd: num(a.reserve_in_usd),
      createdAt: a.pool_created_at ?? null,
      volume24hUsd: num(a.volume_usd?.h24),
      priceChange24hPct: num(a.price_change_percentage?.h24),
      lockedLiquidityPct: num(a.locked_liquidity_percentage),
      isBaseToken: pool.relationships?.base_token?.data?.id === `solana_${address}`,
      buys24h: a.transactions?.h24?.buys ?? null,
      sells24h: a.transactions?.h24?.sells ?? null,
    }
  })
  poolList.sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))

  const distribution = i.holders?.distribution_percentage ?? null
  const holderRows = (holders?.data?.attributes?.holders ?? []).map((h) => ({
    rank: h.rank,
    address: h.address,
    label: h.label ?? null,
    percentage: num(h.percentage),
    valueUsd: num(h.value),
  }))

  let tradeStats = null
  const tradeRows = trades?.data ?? null
  if (tradeRows) {
    let buyVolumeUsd = 0
    let sellVolumeUsd = 0
    let buys = 0
    let sells = 0
    let largestSellUsd = 0
    let oldest = null
    for (const row of tradeRows) {
      const a = row.attributes ?? {}
      const volume = num(a.volume_in_usd) ?? 0
      if (a.kind === 'sell') {
        sells += 1
        sellVolumeUsd += volume
        largestSellUsd = Math.max(largestSellUsd, volume)
      } else if (a.kind === 'buy') {
        buys += 1
        buyVolumeUsd += volume
      }
      if (a.block_timestamp && (!oldest || a.block_timestamp < oldest)) oldest = a.block_timestamp
    }
    const total = buyVolumeUsd + sellVolumeUsd
    tradeStats = {
      count: buys + sells,
      buys,
      sells,
      buyVolumeUsd,
      sellVolumeUsd,
      sellSharePct: total > 0 ? (sellVolumeUsd / total) * 100 : null,
      largestSellUsd,
      since: oldest,
    }
  }

  return {
    address,
    found: Boolean(token?.data),
    name: t.name ?? i.name ?? null,
    symbol: t.symbol ?? i.symbol ?? null,
    decimals: t.decimals ?? i.decimals ?? null,
    imageUrl: i.image_url ?? t.image_url ?? null,
    coingeckoCoinId: t.coingecko_coin_id ?? i.coingecko_coin_id ?? null,
    verified: i.gt_verified === true,
    priceUsd: num(t.price_usd),
    fdvUsd: num(t.fdv_usd),
    marketCapUsd: num(t.market_cap_usd),
    liquidityUsd: num(t.total_reserve_in_usd),
    volume24hUsd: num(t.volume_usd?.h24),
    gtScore: num(i.gt_score),
    hasInfo: Boolean(info?.data),
    // The chain itself is the authority on who controls a mint; Coingecko's copy is the fallback.
    mintAuthority: chain ? (chain.mintAuthority ? 'yes' : 'no') : (i.mint_authority ?? null),
    freezeAuthority: chain ? (chain.freezeAuthority ? 'yes' : 'no') : (i.freeze_authority ?? null),
    chain,
    roundTrip,
    isHoneypot: i.is_honeypot ?? null,
    holderCount: i.holders?.count ?? null,
    top10Pct: num(distribution?.top_10),
    devHoldingPct: num(i.developer_holding_percentage),
    pools: poolList,
    topHolders: holderRows,
    trades: tradeStats,
    whales: normalizeWhales(tradeRows),
    chart: normalizeChart(ohlcv),
  }
}

/**
 * Each check returns { id, level, title, detail }.
 * level: 'ok' | 'warn' | 'danger' | 'unknown'
 */
export function runChecks(n, now = Date.now()) {
  const checks = []
  const add = (id, level, title, detail, extra = {}) => checks.push({ id, level, title, detail, ...extra })
  // An established asset listed on Coingecko (USDC, JUP...) legitimately keeps some powers.
  const listed = Boolean(n.coingeckoCoinId)
  // Widely held, deeply liquid and listed: issuer powers and concentrated holdings are usually
  // the issuer, exchanges, bridges and pools rather than insiders. Those findings are still shown,
  // but as context ("soft") that does not by itself push the verdict to "Be careful".
  const established =
    listed && (n.liquidityUsd ?? 0) >= ESTABLISHED_LIQUIDITY_USD && (n.holderCount ?? 0) >= ESTABLISHED_HOLDERS
  const soft = established ? { soft: true } : {}

  // 1. Mint authority
  if (n.mintAuthority === null) {
    add('mint', 'unknown', 'Mint authority unknown', 'We could not confirm whether new tokens can still be created.')
  } else if (n.mintAuthority === 'no') {
    add('mint', 'ok', 'Supply is fixed', 'Nobody can create new tokens, so your share cannot be diluted by minting.')
  } else if (listed) {
    add(
      'mint',
      'warn',
      'Issuer can mint new tokens',
      'The issuer can still create new tokens. This is normal for stablecoins and some established projects, but check who controls it.',
      soft,
    )
  } else {
    add(
      'mint',
      'danger',
      'Creator can print more tokens',
      'The mint authority is still active. The creator can create unlimited new tokens and sell them, pushing the price toward zero.',
      { critical: true },
    )
  }

  // 2. Freeze authority
  if (n.freezeAuthority === null) {
    add('freeze', 'unknown', 'Freeze authority unknown', 'We could not confirm whether token accounts can be frozen.')
  } else if (n.freezeAuthority === 'no') {
    add('freeze', 'ok', 'Your tokens cannot be frozen', 'Nobody has the power to freeze your token account.')
  } else if (listed) {
    add(
      'freeze',
      'warn',
      'Issuer can freeze accounts',
      'The issuer can freeze token accounts. Regulated stablecoins do this, but it means your balance can be locked.',
      soft,
    )
  } else {
    add(
      'freeze',
      'danger',
      'Creator can freeze your tokens',
      'The freeze authority is still active. The creator can lock your tokens so you can buy but never sell.',
      { critical: true },
    )
  }

  // 2b. Rules built into the token itself (Token-2022 extensions), read from the chain
  const chain = n.chain
  if (chain) {
    const bps = chain.transferFeeBps
    if (bps !== null && bps > 0) {
      const pct = formatPct(bps / 100)
      add(
        'tax',
        bps >= 1000 ? 'danger' : 'warn',
        `${pct} tax on every transfer`,
        `This fee is built into the token. Every buy, sell and transfer loses ${pct}, on top of normal swap fees.`,
        bps >= 5000 ? { critical: true } : {},
      )
    } else if (bps === 0 && chain.transferFeeAuthority) {
      add(
        'tax',
        'warn',
        'A transfer tax can be switched on',
        'There is no fee today, but the issuer keeps the power to add a fee on every transfer of this token.',
        soft,
      )
    } else {
      add('tax', 'ok', 'No transfer tax', 'The token takes no hidden fee when you buy, sell or send it.')
    }

    if (chain.nonTransferable) {
      add(
        'locked',
        'danger',
        'This token cannot be transferred',
        'It is marked non-transferable on-chain. Anything you receive cannot be sent or sold.',
        { critical: true },
      )
    }
    if (chain.permanentDelegate) {
      if (listed) {
        add(
          'delegate',
          'warn',
          'Issuer can move or burn balances',
          'A permanent delegate is set. Regulated issuers use it for compliance, but it means they can take tokens out of any wallet.',
          soft,
        )
      } else {
        add(
          'delegate',
          'danger',
          'Creator can take your tokens back',
          'A permanent delegate is set on this token. Whoever controls it can move or burn the tokens in your wallet at any time.',
          { critical: true },
        )
      }
    }
    if (chain.defaultFrozen) {
      add(
        'frozen',
        listed ? 'warn' : 'danger',
        'New holders start frozen',
        'Accounts for this token are frozen until the issuer unfreezes them, so you may be unable to sell what you buy.',
        listed ? soft : { critical: true },
      )
    }
    if (chain.transferHook) {
      add(
        'hook',
        'warn',
        'Custom code runs on every transfer',
        'A transfer hook program is attached. It can add conditions to transfers, including blocking them.',
        soft,
      )
    }
  }

  // 3. Honeypot flag
  if (n.isHoneypot === true || n.isHoneypot === 'yes') {
    add(
      'honeypot',
      'danger',
      'Flagged as a honeypot',
      'This token is flagged as a honeypot: buyers are typically unable to sell.',
      { critical: true },
    )
  } else if (n.isHoneypot === false || n.isHoneypot === 'no') {
    add('honeypot', 'ok', 'Not flagged as a honeypot', 'No honeypot behaviour has been detected.')
  }

  // 3b. Round trip: price a small buy and the sale of what it returns
  const rt = n.roundTrip
  if (rt?.status === 'no_sell_route') {
    add(
      'exit',
      'danger',
      'No way to sell right now',
      'A buy can be priced for this token, but selling the same amount back cannot. If you cannot sell, your money is stuck. This is how honeypots behave.',
      { critical: true },
    )
  } else if (rt?.status === 'no_buy_route') {
    add(
      'exit',
      'unknown',
      'No swap route found',
      'Jupiter could not price a trade for this token right now, so we could not test buying and selling it.',
    )
  } else if (rt?.status === 'ok') {
    const loss = rt.lossPct
    const sol = (lamports) => (lamports / 1e9).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
    const sample = `A test quote: ${sol(rt.inLamports)} SOL in, ${sol(rt.backLamports)} SOL back if you sell straight away.`
    if (loss >= 30) {
      add(
        'exit',
        'danger',
        `Selling straight back loses ${formatPct(loss)}`,
        `${sample} That gap comes from token taxes, thin liquidity or both, and it is money you lose the moment you buy.`,
      )
    } else if (loss >= 10) {
      add(
        'exit',
        'warn',
        `Selling straight back loses ${formatPct(loss)}`,
        `${sample} Expect to give up that much to fees, price impact and any token tax.`,
      )
    } else {
      add(
        'exit',
        'ok',
        loss < 0.1
          ? 'You can sell it (round trip costs under 0.1%)'
          : `You can sell it (round trip costs ${formatPct(loss)})`,
        `${sample} This covers swap fees, price impact and any token tax.`,
      )
    }
  }

  // 4. Liquidity
  const liq = n.liquidityUsd
  if (liq === null) {
    add('liquidity', 'unknown', 'Liquidity unknown', 'We could not read how much money sits in this token’s pools.')
  } else if (liq < 5_000) {
    add(
      'liquidity',
      'danger',
      `Almost no liquidity (${formatUsd(liq)})`,
      'There is very little money in the pools. Even a small sale will crash the price, and you may not be able to exit.',
      { critical: true },
    )
  } else if (liq < 25_000) {
    add(
      'liquidity',
      'danger',
      `Very thin liquidity (${formatUsd(liq)})`,
      'The pools are small. Expect heavy slippage and sharp price swings on modest trades.',
    )
  } else if (liq < 150_000) {
    add(
      'liquidity',
      'warn',
      `Thin liquidity (${formatUsd(liq)})`,
      'Small trades are fine, but larger buys or sells will move the price noticeably.',
    )
  } else {
    add(
      'liquidity',
      'ok',
      `Healthy liquidity (${formatUsd(liq)})`,
      'There is enough money in the pools for ordinary trades to go through without large slippage.',
    )
  }

  // 5. Liquidity lock on the main pool (only reported when the API has it)
  const mainPool = n.pools[0] ?? null
  if (mainPool && mainPool.lockedLiquidityPct !== null) {
    const locked = mainPool.lockedLiquidityPct
    if (locked >= 80) {
      add(
        'lock',
        'ok',
        `Liquidity is locked (${locked.toFixed(0)}%)`,
        'Most of the main pool’s liquidity is locked or burned, so it cannot simply be withdrawn.',
      )
    } else if (locked >= 30) {
      add(
        'lock',
        'warn',
        `Liquidity partly locked (${locked.toFixed(0)}%)`,
        'Only part of the main pool is locked. The rest can be withdrawn by whoever provided it.',
      )
    } else {
      add(
        'lock',
        'warn',
        `Liquidity is not locked (${locked.toFixed(0)}%)`,
        'The liquidity in the main pool can be pulled at any time, which is how most rug pulls happen.',
      )
    }
  }

  // 6. Pool age
  const createdTimes = n.pools.map((p) => (p.createdAt ? Date.parse(p.createdAt) : NaN)).filter(Number.isFinite)
  if (createdTimes.length === 0) {
    add(
      'age',
      n.found ? 'unknown' : 'danger',
      'No trading pool found',
      'We could not find a pool for this token, so there is no trading history to judge.',
    )
  } else {
    const age = now - Math.min(...createdTimes)
    const text = formatAge(age)
    if (age < DAY) {
      add(
        'age',
        'danger',
        `Brand new (${text} old)`,
        'Trading started less than a day ago. Most scam tokens fail within their first hours.',
      )
    } else if (age < 7 * DAY) {
      add(
        'age',
        'warn',
        `Very young (${text} old)`,
        'Trading started less than a week ago, so there is little history to go on.',
      )
    } else if (age < 30 * DAY && established) {
      // Pools are only the ones trading most today. A widely held, listed token often moves to newer
      // pools, so a few weeks here says little about the token itself.
      add(
        'age',
        'warn',
        `Main pools opened ${text} ago`,
        'That is the age of its largest pools today, not of the token. Widely held tokens listed on Coingecko often move to newer pools, so this is shown as context only.',
        { soft: true },
      )
    } else if (age < 30 * DAY) {
      add('age', 'warn', `Young (${text} old)`, 'This token has under a month of trading history.')
    } else {
      add('age', 'ok', `Established (${text} old)`, 'This token has been trading for over a month.')
    }
  }

  // 7. Holder concentration
  if (n.top10Pct === null) {
    add('holders', 'unknown', 'Holder data unavailable', 'We could not read how the supply is spread across wallets.')
  } else {
    const pct = n.top10Pct
    const count = n.holderCount ? ` across ${n.holderCount.toLocaleString('en-US')} holders` : ''
    const note = ' This can include exchange and pool wallets.'
    if (established && pct < 90) {
      add(
        'holders',
        pct >= 35 ? 'warn' : 'ok',
        `Top 10 wallets hold ${pct.toFixed(0)}%`,
        pct >= 35
          ? `For a widely held, listed token${count}, the largest wallets are usually exchanges, bridges and liquidity pools rather than insiders.`
          : `Supply is reasonably spread out${count}.`,
        pct >= 35 ? { soft: true } : {},
      )
    } else if (pct >= 60) {
      add(
        'holders',
        'danger',
        `Top 10 wallets hold ${pct.toFixed(0)}%`,
        `A handful of wallets control most of the supply${count}. If one of them sells, the price can collapse.${note}`,
      )
    } else if (pct >= 35) {
      add(
        'holders',
        'warn',
        `Top 10 wallets hold ${pct.toFixed(0)}%`,
        `Supply is fairly concentrated${count}. A large holder selling would hit the price hard.${note}`,
      )
    } else {
      add('holders', 'ok', `Top 10 wallets hold ${pct.toFixed(0)}%`, `Supply is reasonably spread out${count}.`)
    }
  }

  // 8. Developer holding
  if (n.devHoldingPct !== null) {
    const dev = n.devHoldingPct
    if (dev >= 20) {
      add(
        'dev',
        'danger',
        `Developer holds ${dev.toFixed(1)}%`,
        'The creator’s wallet holds a large share of the supply and could dump it on buyers.',
      )
    } else if (dev >= 5) {
      add(
        'dev',
        'warn',
        `Developer holds ${dev.toFixed(1)}%`,
        'The creator still holds a meaningful share of the supply.',
      )
    } else {
      add('dev', 'ok', `Developer holds ${dev.toFixed(1)}%`, 'The creator’s wallet holds little of the supply.')
    }
  }

  // 9. Sell pressure from recent trades in the main pool
  const tr = n.trades
  if (!tr || tr.count < 10 || tr.sellSharePct === null) {
    add(
      'sells',
      'unknown',
      'Too few recent trades',
      'There were not enough trades in the last 24 hours to measure buying versus selling.',
    )
  } else {
    const share = tr.sellSharePct
    const summary = `${formatUsd(tr.sellVolumeUsd)} sold vs ${formatUsd(tr.buyVolumeUsd)} bought across the last ${tr.count} trades.`
    if (share >= 70) {
      add(
        'sells',
        'danger',
        `Heavy selling (${share.toFixed(0)}% of volume)`,
        `People are mostly getting out. ${summary}`,
      )
    } else if (share >= 58) {
      add(
        'sells',
        'warn',
        `More selling than buying (${share.toFixed(0)}%)`,
        `Sellers have the upper hand right now. ${summary}`,
      )
    } else if (tr.sells === 0 && tr.buys >= 20) {
      add(
        'sells',
        'danger',
        'Nobody is selling',
        `${tr.buys} buys and zero sells. When holders cannot sell, that is the signature of a honeypot.`,
        { critical: true },
      )
    } else {
      add(
        'sells',
        'ok',
        `Balanced trading (${share.toFixed(0)}% sells)`,
        `Buying and selling are in a normal range. ${summary}`,
      )
    }
  }

  return checks
}

const WEIGHTS = { danger: 22, warn: 8, unknown: 4, ok: 0 }

export function verdictFor(n, checks) {
  if (!n.found) {
    return {
      level: 'unknown',
      score: null,
      headline: 'Token not found',
      summary:
        'This address is not trading on any Solana DEX that Coingecko tracks. Double-check the address before sending money anywhere.',
    }
  }
  const dangers = checks.filter((c) => c.level === 'danger')
  const warns = checks.filter((c) => c.level === 'warn' && !c.soft)
  const critical = dangers.some((c) => c.critical)
  const penalty = checks.reduce((sum, c) => sum + (c.soft ? SOFT_WEIGHT : WEIGHTS[c.level]) + (c.critical ? 15 : 0), 0)
  const score = Math.max(0, Math.min(100, 100 - penalty))

  let level = 'low'
  if (critical || dangers.length >= 2) level = 'high'
  else if (dangers.length === 1 || warns.length >= 2) level = 'medium'

  const name = n.symbol ? `$${n.symbol}` : 'This token'
  const reasons = [...dangers, ...warns].slice(0, 2).map((c) => c.title.toLowerCase())
  let headline
  let summary
  if (level === 'high') {
    headline = 'High risk'
    summary = `${name} shows serious red flags: ${reasons.join(' and ')}. Only put in money you are prepared to lose entirely.`
  } else if (level === 'medium') {
    headline = 'Be careful'
    summary = `${name} has some warning signs: ${reasons.join(' and ')}. Keep any position small.`
  } else {
    headline = 'No major red flags'
    summary = `${name} passes the basic safety checks. That does not make it a good investment, only a less obviously dangerous one.`
  }
  return { level, score, headline, summary }
}

export function buildReport(raw, now = Date.now()) {
  const n = normalize(raw)
  const checks = n.found ? runChecks(n, now) : []
  const verdict = verdictFor(n, checks)
  return {
    address: n.address,
    found: n.found,
    name: n.name,
    symbol: n.symbol,
    decimals: n.decimals,
    imageUrl: n.imageUrl,
    verified: n.verified,
    coingeckoCoinId: n.coingeckoCoinId,
    priceUsd: n.priceUsd,
    fdvUsd: n.fdvUsd,
    marketCapUsd: n.marketCapUsd,
    liquidityUsd: n.liquidityUsd,
    volume24hUsd: n.volume24hUsd,
    priceChange24hPct: n.pools[0]?.isBaseToken ? n.pools[0].priceChange24hPct : null,
    gtScore: n.gtScore,
    verdict,
    checks: checks.map(({ critical, ...rest }) => rest),
    pools: n.pools.slice(0, 5).map(({ isBaseToken, buys24h, sells24h, ...rest }) => rest),
    holders: { count: n.holderCount, top10Pct: n.top10Pct, top: n.topHolders },
    trades: n.trades,
    whales: n.whales,
    chart: n.chart,
    fetchedAt: new Date(now).toISOString(),
  }
}
