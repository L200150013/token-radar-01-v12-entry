[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/L200150013/token-radar-01-v12-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/L200150013/token-radar-01-v12-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — radar-2

The best token launch radar: every protocol in the sealed DefiLlama snapshot that records no
token, ranked by what its launch would be worth, each with the steps to farm it.

## The model (radar-2)

Implied value = TVL × 0.25 × size taper × growth × maturity — from the snapshot's own figures
only, never from a hardcoded list of names:

- **Base:** TVL × 0.25.
- **Size taper:** (floor / TVL)^0.15 above the $50M watchlist floor, 1 below it. A launch rarely
  prices at a fixed fraction of TVL, so the multiple bends down as a protocol grows.
- **Growth:** asymmetric on the 7-day TVL change. Declines cost more than equal gains pay, and
  growth past +20% earns a momentum tier.
- **Maturity:** 0.6 + age / 1095 days × 0.4, capped at three years. Longer with no token, more
  pent-up launch value.

The board covers the whole 40-protocol watchlist plus every other rankable pre-token protocol
in the snapshot — the watchlist is a floor, never a ceiling. Rankable means passing the
watchlist's own no-token rule: no token recorded, not a wrapped, staked or bridged product of a
token that already trades, not an exchange product, not a versioned pool. Live-token protocols
are kept apart in their own view, shown at the market's own values.

## The dashboard

A static page with no network: a sortable, filterable board, a detail view for every protocol
with the model's own breakdown (base × taper × growth × maturity) and a seven-step farm plan
with chain-aware gas costs, plus the live-token view.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

Node 22.18 or later, standard library only. The program reads the snapshot, writes
`board.json`, `data.js`, `dashboard/` and `screenshots/` to the output directory, and writes
`dossier.json` with the vendored make.fun library.
