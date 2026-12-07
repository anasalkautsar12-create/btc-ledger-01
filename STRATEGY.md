# STRATEGY.md — BTC Ledger bot

## Goal

Maximise `score = final BTC × (1 − worst drawdown)`. Return alone is not
enough: a 10% gain with a 10% drawdown scores about the same as holding
still, and a 10% loss with a 10% drawdown scores far worse than holding
still. So the bot must capture upside while keeping drawdown shallow, and
it must trade rarely — every trade pays 0.3% and every fill is one step
late, so whipsaws are pure loss.

## Evidence from the practice window

The kit's practice window (1–4 Dec 2026, 288 steps) is an uptrend in BTC
terms: ETH +9.5%, SOL +7.1%, RAY +9.9% against BTC, with 15-minute
volatility around 0.3–0.5%.

- One-candle momentum baseline (buy 20% on an up candle, sell 100% on a
  down candle): score **0.621**, final 0.788 BTC, worst drawdown 21.2%,
  440 trades, 0.232 BTC of fees. Overtrading destroys it.
- Buy 33% of each asset once and hold: score **1.054**, final 1.081 BTC,
  drawdown 2.45%, 3 trades. Excellent in an uptrend.
- The same buy-and-hold on the practice window with returns inverted
  (a downtrend of the same size): score **0.821**. It keeps the loss.
- This bot (market-filtered trend, below): practice **0.995**, inverted
  **0.956**, shuffled returns **0.950**, 27 trades. It gives up about
  6% of the uptrend score to buy roughly 13 points of protection in a
  downtrend. With only three prizes and thousands of entries, that
  trade is worth it: in a downtrend the buy-and-hold crowd scores ~0.82,
  in an uptrend the top scores cluster near 1.09, so the filtered bot is
  competitive in both regimes instead of only one.

## Rules

1. **Broad market filter (12 hours).** The equal-weight index of ETH, SOL
   and RAY (each normalised by its first close) must be higher than it was
   48 steps ago. If it is not, buy nothing. If a position is held and the
   index turns negative, sell it all. The three assets move together
   (15-minute correlations 0.49–0.78 in practice), so a broad filter is
   more reliable than any single asset's signal.
2. **Entry (2 hours).** Only while the broad trend is up: buy 25% of total
   holdings when the asset's close is more than 0.8% above its close 8
   steps ago. The 0.8% bar is about 2–3 times the typical 15-minute noise
   and well above the 0.3% fee, so a single noisy candle cannot trigger it.
   At most 75% is ever invested; 25% stays in BTC as a buffer.
3. **Exit.** While holding, sell 100% when any of these is true:
   - the asset's 2-hour momentum falls below −0.6%;
   - the broad 12-hour trend turns negative;
   - the close falls 2.5% below the highest close since entry (trailing
     stop, which caps the loss on any single position at roughly 2.5%
     plus the fill lag).
4. **Otherwise hold.** No other trades. No leverage, no shorting, no
   prediction beyond the two trend windows above.

## What it does not do

- No fitting to the practice window beyond the regime comparison above:
  the windows (12h / 2h) and thresholds (0.8% / −0.6% / 2.5%) are round
  numbers, and neighbouring values score within a few points of each other
  in the same tests, so the result does not hinge on one tuned number.
- No volume (the feed always sends volume "0"), no high/low (information
  only; fills and marks use open/close), no external data, no randomness,
  no time-of-day or calendar effects. Two runs on the same candles give
  the same decisions.
- No trade on the last step can fill, so late signals are harmless holds
  in effect; the bot still answers every line, including the last.

## Implementation notes

- `main.ts`, one file, no imports, Node 22 erasable TypeScript.
- Prices are compared as `BigInt` (exact integer pBTC strings); the broad
  index is a mean of ratios in float, deterministic for the same input.
- Held state is inferred from fills, as in the kit baselines: an order
  decided on a line fills at the next candle's open, so it counts as held
  only when the next line for that asset closes exactly one step later.
- Every line is answered, including unparseable ones, with `hold`.
