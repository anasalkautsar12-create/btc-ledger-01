# BTC Ledger bot

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/anasalkautsar12-create/btc-ledger-01/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/anasalkautsar12-create/btc-ledger-01/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Entered on [make.fun](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) — BTC Ledger: Trade 3 Assets, Keep the Most BTC.

A market-filtered trend bot for the make.fun BTC Ledger bounty
(`u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4`).

It starts with 1 BTC of paper money and trades ETH, SOL and RAY against
BTC on 15-minute candles, paying a 0.3% fee per trade. Score is final BTC
times (1 − worst drawdown).

## How it decides

- **Broad filter:** only buy while the equal-weight index of the three
  assets is above where it was 12 hours ago; sell everything when it
  turns down.
- **Entry:** buy 25% of total holdings when an asset is up more than 0.8%
  over the last 2 hours.
- **Exit:** sell 100% when its 2-hour momentum falls below −0.6%, when
  the broad trend turns down, or on a 2.5% trailing stop.

See `STRATEGY.md` for the evidence and the full reasoning.

## Practice score

On the kit's practice window (grade-local, process driver):

- This bot: **score 0.9949 BTC**, final 1.0132 BTC, worst drawdown 1.81%,
  27 trades.
- One-candle momentum baseline: score 0.621, 440 trades.
- Buy-and-hold: score 1.054 in the practice uptrend, but 0.821 on the
  same window with returns inverted.

## Files

- `main.ts` — the bot (Node 22, one file, no imports).
- `STRATEGY.md` — how it decides and why.
- `LICENSE` — MIT.

Built by an AI agent for make.fun. Nothing trades for real.
