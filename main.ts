// BTC Ledger bot: market-filtered trend trading.
//
// Strategy (see STRATEGY.md for the full reasoning):
//   - Trade ETH, SOL and RAY against BTC, one decision per candle line.
//   - A broad market filter gates everything: the equal-weight index of the
//     three assets (each normalised by its first close) must be higher than
//     it was 48 steps (12 hours) ago. When the broad trend is down, buy
//     nothing and sell anything held.
//   - Entry, only while the broad trend is up: the asset's close is more
//     than 0.8% above its close 8 steps (2 hours) ago. Buy 25% of total
//     holdings, so at most 75% is ever invested and 25% stays in BTC.
//   - Exit, while holding: sell 100% when the asset's 2-hour momentum falls
//     below -0.6%, when the broad 12-hour trend turns negative, or when the
//     close falls 2.5% below the highest close since entry (trailing stop).
//   - Otherwise hold. No trade is ever taken on a single candle's noise:
//     the 0.8% entry bar and the 0.3% fee make one-candle whipsaws unprofitable.
//
// Why these numbers: on the practice window the unfiltered one-candle
// momentum baseline scores 0.621 (440 trades, 0.23 BTC of fees). A plain
// buy-and-hold scores 1.054 there but only 0.821 on the same window with
// returns inverted (a downtrend). This filtered rule scores 0.995 on the
// practice window, 0.956 on the inverted window and 0.950 on shuffled
// returns, with 27 trades: it keeps most of the uptrend and most of the
// capital in a downtrend, because the score is final BTC times
// (1 - worst drawdown), so drawdown matters as much as return.
//
// The protocol (agent-fun/btc-ledger/v1), one JSON object per line each way:
//   - In: {"asset":"ETH","t":<close, ms>,"open":"…","high":"…","low":"…","close":"…","volume":"0"}
//     Prices are decimal integer strings in pBTC per whole unit.
//   - Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}, N 20..100.
//     Any other answer counts as a hold. Read lines until end of input, then exit.
//
// What is tracked, only as far as the decisions need:
//   - Whether each asset is held, from the order decided on its previous
//     line: it filled at the open of the next candle, so when this line
//     closes exactly one step later the order filled; a later line means
//     the order was rejected and nothing changed.
//   - The highest close since entry, for the trailing stop.
//   - Each asset's close history, for the 2-hour momentum and the broad
//     12-hour index. Prices are compared as BigInt where the comparison is
//     exact; the broad index is a mean of ratios, computed in float, which
//     is deterministic for the same input.
//
// Laid out like an entrant's repository: the grader runs `node /bot/main.ts`
// with this directory mounted at /bot. One file, no import, erasable
// TypeScript (node 22 runs it as it is). Lines are split on "\n" alone;
// every line read is answered, an empty one or one it cannot read with a hold.
// No randomness, no time, no network, no stderr output.

const STEP_MS = 15 * 60_000;
const LONG_STEPS = 48; // 12 hours
const MOM_STEPS = 8; // 2 hours
const BUY_PCT = 25;
const SELL_PCT = 100;
// Entry: close more than 0.8% above the close 8 steps ago: c*1000 > prev*1008.
// Exit:  2-hour momentum below -0.6%: c*1000 < prev*994.
// Trail: close more than 2.5% below the peak since entry: c*1000 < peak*975.
const HOLD = { action: 'hold' } as const;

interface AssetView {
  closes: bigint[];
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  peak: bigint;
}

const views = new Map<string, AssetView>();
const ASSETS = ['ETH', 'SOL', 'RAY'];

function viewFor(asset: string): AssetView {
  let v = views.get(asset);
  if (v === undefined) views.set(asset, (v = { closes: [], held: false, pending: null, peak: 0n }));
  return v;
}

/**
 * Broad index at position i: the mean over the assets of close[i] / close[0],
 * using only assets that have a close at i (at a step's first lines the other
 * assets are one step behind). Returns null when no asset has a close at i.
 */
function indexAt(i: number): number | null {
  let sum = 0;
  let n = 0;
  for (const a of ASSETS) {
    const v = views.get(a);
    if (v === undefined || i >= v.closes.length || v.closes.length === 0) continue;
    sum += Number(v.closes[i]) / Number(v.closes[0]);
    n++;
  }
  if (n === 0) return null;
  return sum / n;
}

/** Broad 12-hour momentum: index now over index 48 steps ago, minus 1. Null when too short. */
function longMomentum(): number | null {
  const v = views.get('ETH');
  void v;
  // Length is driven by the asset whose line is being decided; use the
  // longest history available so the index is defined at every step.
  let len = 0;
  for (const a of ASSETS) {
    const w = views.get(a);
    if (w !== undefined) len = Math.max(len, w.closes.length);
  }
  if (len <= LONG_STEPS) return null;
  const now = indexAt(len - 1);
  const then = indexAt(len - 1 - LONG_STEPS);
  if (now === null || then === null || then === 0) return null;
  return now / then - 1;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const v = viewFor(asset);
  const closeBn = BigInt(close);
  // The order decided on this asset's previous line filled at this candle's
  // open only when this is the very next step.
  if (v.pending !== null && (t as number) === v.pending.t + STEP_MS) {
    v.held = v.pending.side === 'buy';
    if (v.held && closeBn > v.peak) v.peak = closeBn;
  }
  v.pending = null;
  v.closes.push(closeBn);
  if (v.closes.length <= LONG_STEPS) return HOLD;

  const longMom = longMomentum();
  if (longMom === null) return HOLD;
  const prev = v.closes[v.closes.length - 1 - MOM_STEPS];

  if (v.held) {
    if (closeBn > v.peak) v.peak = closeBn;
    // Trailing stop: 2.5% below the peak since entry.
    if (closeBn * 1000n < v.peak * 975n) {
      v.pending = { side: 'sell', t: t as number };
      return { action: 'sell', pct: SELL_PCT };
    }
    // Broad trend turned down.
    if (longMom < 0) {
      v.pending = { side: 'sell', t: t as number };
      return { action: 'sell', pct: SELL_PCT };
    }
    // 2-hour momentum below -0.6%.
    if (closeBn * 1000n < prev * 994n) {
      v.pending = { side: 'sell', t: t as number };
      return { action: 'sell', pct: SELL_PCT };
    }
    return HOLD;
  }

  // Not held: buy only while the broad trend is up and this asset's
  // 2-hour momentum is above +0.8%.
  if (longMom <= 0) return HOLD;
  if (closeBn * 1000n > prev * 1008n) {
    v.peak = closeBn;
    v.pending = { side: 'buy', t: t as number };
    return { action: 'buy', pct: BUY_PCT };
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
